import type { Config } from "@netlify/functions";
import { desc } from "drizzle-orm";
import { db } from "../../db/index.js";
import { chatMessages } from "../../db/schema.js";
import { exigirAcesso } from "../../lib/auth.js";

/* Conversas do site agrupadas por sessão, para a aba "Conversas do site" do CRM.
   É o histórico do que os visitantes escreveram: exige sessão com acesso interno. */
export default async (req: Request) => {
  if (req.method !== "GET") {
    return Response.json({ error: "Método não permitido" }, { status: 405 });
  }

  const bloqueio = await exigirAcesso();
  if (bloqueio) return bloqueio;

  try {
    const rows = await db
      .select()
      .from(chatMessages)
      .orderBy(desc(chatMessages.createdAt))
      .limit(600);

    const bySession = new Map<
      string,
      { sessionId: string; lastMessageAt: Date | null; messages: { role: string; content: string; createdAt: Date | null }[] }
    >();

    // As mensagens vêm da mais recente para a mais antiga; dentro da sessão a
    // ordem é invertida no fim para o histórico ser lido de cima para baixo.
    for (const row of rows) {
      let session = bySession.get(row.sessionId);
      if (!session) {
        session = { sessionId: row.sessionId, lastMessageAt: row.createdAt, messages: [] };
        bySession.set(row.sessionId, session);
      }
      session.messages.push({ role: row.role, content: row.content, createdAt: row.createdAt });
    }

    const sessions = [...bySession.values()].map((session) => ({
      ...session,
      messages: session.messages.reverse(),
    }));

    return Response.json({ sessions }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("conversations:", error);
    return Response.json({ error: "Não foi possível carregar as conversas." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/conversations",
};
