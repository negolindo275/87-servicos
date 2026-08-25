import type { Config } from "@netlify/functions";
import Anthropic from "@anthropic-ai/sdk";
import { and, eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { chatMessages, leads } from "../../db/schema.js";
import {
  buildSalesSystemPrompt,
  extractPhone,
  loadAgentSettings,
  resolveModel,
} from "../../lib/agent.js";

type Turn = { role: "user" | "assistant"; content: string };

/* Agente de vendas do site. Responde na própria página (seção "Consultor" e
   bolha flutuante) e no teste do CRM, sempre com a configuração salva no CRM. */
export default async (req: Request) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Método não permitido" }, { status: 405 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const message = String(body.message ?? "").trim().slice(0, 2000);
    const sessionId = String(body.sessionId ?? "site-anonimo").slice(0, 100);
    if (!message) return Response.json({ error: "Mensagem vazia." }, { status: 400 });

    const settings = await loadAgentSettings();

    // Agente pausado no CRM: o site recebe a mensagem de pausa, não uma resposta de IA.
    if (settings.active !== 1) {
      return Response.json({ response: settings.pausedMessage });
    }

    const history: Turn[] = Array.isArray(body.history)
      ? body.history
          .filter((turn: Turn) => turn && (turn.role === "user" || turn.role === "assistant"))
          .slice(-10)
          .map((turn: Turn) => ({ role: turn.role, content: String(turn.content).slice(0, 2000) }))
      : [];

    const anthropic = new Anthropic();
    const completion = await anthropic.messages.create({
      model: resolveModel(settings.model),
      max_tokens: 600,
      system: buildSalesSystemPrompt(settings),
      messages: [...history, { role: "user", content: message }],
    });

    const reply = completion.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();

    if (!reply) {
      return Response.json({ error: "O agente não conseguiu responder agora." }, { status: 502 });
    }

    await db.insert(chatMessages).values([
      { sessionId, role: "user", content: message },
      { sessionId, role: "assistant", content: reply },
    ]);

    if (settings.captureLeads === 1) {
      await captureLeadFromChat(message, sessionId);
    }

    return Response.json({ response: reply });
  } catch (error) {
    console.error("chat:", error);
    return Response.json({ error: "Não foi possível falar com o agente agora." }, { status: 500 });
  }
};

/* Telefone dito no chat vale como lead: a equipe comercial não perde o contato
   se o visitante nunca preencher o formulário. Um lead por telefone. */
async function captureLeadFromChat(message: string, sessionId: string) {
  const phone = extractPhone(message);
  if (!phone) return;

  const [existing] = await db
    .select({ id: leads.id })
    .from(leads)
    .where(and(eq(leads.source, "agente-ia"), eq(leads.phone, phone)))
    .limit(1);
  if (existing) return;

  await db.insert(leads).values({
    name: "Contato pelo chat do site",
    phone,
    message: `${message}\n\n(sessão ${sessionId})`,
    source: "agente-ia",
  });
}

export const config: Config = {
  path: "/api/chat",
};
