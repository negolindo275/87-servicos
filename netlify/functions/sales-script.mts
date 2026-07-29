import type { Config } from "@netlify/functions";
import Anthropic from "@anthropic-ai/sdk";
import { desc } from "drizzle-orm";
import { db } from "../../db/index.js";
import { salesScripts } from "../../db/schema.js";
import {
  COMPANY,
  PLAYBOOK,
  SCRIPT_GOALS,
  goalLabel,
  loadAgentSettings,
  resolveModel,
} from "../../lib/agent.js";
import { exigirAcesso } from "../../lib/auth.js";

/* Criador de scripts do CRM: escreve a mensagem de abordagem pronta para o
   WhatsApp, seguindo o mesmo playbook comercial do agente do site. Gasta modelo
   de IA e mostra dados de leads, então é só para quem tem acesso interno. */
export default async (req: Request) => {
  try {
    const bloqueio = await exigirAcesso();
    if (bloqueio) return bloqueio;

    if (req.method === "GET") {
      const scripts = await db
        .select()
        .from(salesScripts)
        .orderBy(desc(salesScripts.createdAt))
        .limit(30);

      return Response.json({ goals: SCRIPT_GOALS, scripts }, { headers: { "Cache-Control": "no-store" } });
    }

    if (req.method !== "POST") {
      return Response.json({ error: "Método não permitido" }, { status: 405 });
    }

    const body = await req.json().catch(() => ({}));
    const phone = String(body.phone ?? "").trim();
    if (!phone) return Response.json({ error: "Informe o telefone do lead." }, { status: 400 });

    const goal = SCRIPT_GOALS.some((item) => item.id === body.goal) ? String(body.goal) : SCRIPT_GOALS[0].id;
    const contactName = String(body.contactName ?? "").trim();
    const businessType = String(body.businessType ?? "").trim();
    const serviceInterest = String(body.serviceInterest ?? "").trim();
    const notes = String(body.notes ?? "").trim();
    const leadId = Number(body.leadId);

    const settings = await loadAgentSettings();
    const anthropic = new Anthropic();

    const completion = await anthropic.messages.create({
      model: resolveModel(settings.model),
      max_tokens: 700,
      system: [
        `Você escreve mensagens de WhatsApp para a equipe comercial da ${COMPANY.name}, empresa de facilities que atende ${COMPANY.region}.`,
        `SERVIÇOS:\n- ${COMPANY.services.join("\n- ")}`,
        `PROVAS QUE VOCÊ PODE CITAR:\n- ${COMPANY.proof.join("\n- ")}`,
        PLAYBOOK,
        [
          "REGRAS DA MENSAGEM:",
          "- Português do Brasil, tom de conversa, tratamento por você.",
          "- No máximo 6 linhas curtas, prontas para colar no WhatsApp.",
          "- Sem assunto de e-mail, sem saudação genérica longa, sem emoji em excesso (no máximo um).",
          "- Termine com uma única pergunta ou convite claro.",
          "- Não invente preço, prazo, desconto ou dado que não foi informado.",
          "- Devolva apenas o texto da mensagem, sem títulos, sem aspas e sem explicações.",
        ].join("\n"),
      ].join("\n\n"),
      messages: [
        {
          role: "user",
          content: [
            `Objetivo do contato: ${goalLabel(goal)}.`,
            contactName ? `Contato: ${contactName}.` : "Contato: nome não informado.",
            businessType ? `Empreendimento: ${businessType}.` : null,
            serviceInterest ? `Serviço de interesse: ${serviceInterest}.` : null,
            notes ? `Contexto e objeções: ${notes}` : null,
            settings.offer?.trim() ? `Condição comercial vigente: ${settings.offer.trim()}` : null,
            `Assine como equipe comercial da ${COMPANY.name} e ofereça o WhatsApp ${COMPANY.whatsapp} apenas se fizer sentido.`,
          ]
            .filter(Boolean)
            .join("\n"),
        },
      ],
    });

    const script = completion.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();

    if (!script) {
      return Response.json({ error: "Não foi possível gerar o script agora." }, { status: 502 });
    }

    await db.insert(salesScripts).values({
      leadId: Number.isInteger(leadId) && leadId > 0 ? leadId : null,
      goal,
      contactName: contactName || null,
      phone,
      businessType: businessType || null,
      serviceInterest: serviceInterest || null,
      notes: notes || null,
      content: script,
    });

    return Response.json({
      script,
      goalLabel: goalLabel(goal),
      whatsappLink: whatsappLink(phone, script),
    });
  } catch (error) {
    console.error("sales-script:", error);
    return Response.json({ error: "Não foi possível gerar o script agora." }, { status: 500 });
  }
};

function whatsappLink(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, "");
  const withCountry = digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
  return `https://wa.me/${withCountry}?text=${encodeURIComponent(text)}`;
}

export const config: Config = {
  path: "/api/sales-script",
};
