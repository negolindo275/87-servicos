import type { Config } from "@netlify/functions";
import { desc, eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { leads } from "../../db/schema.js";
import { exigirAcesso } from "../../lib/auth.js";

const STATUSES = ["novo", "contatado", "fechado"];

/* Lista e atualiza leads para o CRM e para a página /admin.
   Dados de clientes: só responde a quem tem sessão com acesso interno. */
export default async (req: Request) => {
  try {
    const bloqueio = await exigirAcesso();
    if (bloqueio) return bloqueio;

    if (req.method === "GET") {
      const rows = await db.select().from(leads).orderBy(desc(leads.createdAt)).limit(500);
      return Response.json(rows, { headers: { "Cache-Control": "no-store" } });
    }

    if (req.method === "PATCH") {
      const body = await req.json().catch(() => ({}));
      const id = Number(body.id);
      const status = String(body.status ?? "");

      if (!Number.isInteger(id) || id <= 0) {
        return Response.json({ error: "Lead inválido." }, { status: 400 });
      }
      if (!STATUSES.includes(status)) {
        return Response.json({ error: "Status inválido." }, { status: 400 });
      }

      const [updated] = await db.update(leads).set({ status }).where(eq(leads.id, id)).returning();
      if (!updated) return Response.json({ error: "Lead não encontrado." }, { status: 404 });

      return Response.json(updated);
    }

    return Response.json({ error: "Método não permitido" }, { status: 405 });
  } catch (error) {
    console.error("leads:", error);
    return Response.json({ error: "Não foi possível acessar os leads." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/leads",
};
