import type { Config } from "@netlify/functions";
import { db } from "../../db/index.js";
import { leads } from "../../db/schema.js";

/* Formulário "Peça uma Proposta" da página inicial. */
export default async (req: Request) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Método não permitido" }, { status: 405 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const name = String(body.name ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const message = String(body.message ?? "").trim();

    if (!name || !phone || !message) {
      return Response.json({ error: "Informe nome, telefone e mensagem." }, { status: 400 });
    }

    const [lead] = await db
      .insert(leads)
      .values({
        name: name.slice(0, 160),
        phone: phone.slice(0, 40),
        company: String(body.company ?? "").trim().slice(0, 160) || null,
        service: String(body.service ?? "").trim().slice(0, 120) || null,
        message: message.slice(0, 4000),
        source: "site",
      })
      .returning({ id: leads.id });

    return Response.json({ success: true, id: lead.id }, { status: 201 });
  } catch (error) {
    console.error("lead-capture:", error);
    return Response.json({ error: "Não foi possível registrar seu contato agora." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/lead-capture",
};
