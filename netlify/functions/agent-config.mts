import type { Config } from "@netlify/functions";
import { eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { agentSettings } from "../../db/schema.js";
import { loadAgentSettings, resolveModel, toAdminShape, toPublicShape } from "../../lib/agent.js";
import { exigirAcesso } from "../../lib/auth.js";

/* Controle remoto do agente: o site lê a forma pública em cada visita e o CRM
   lê/grava a configuração completa. Salvar aqui vale na hora, sem republicar.

   A forma pública (?scope=public) fica aberta porque é o que a página inicial
   precisa para saudar o visitante; a configuração completa e qualquer gravação
   só respondem a quem tem acesso interno. */
export default async (req: Request) => {
  try {
    if (req.method === "GET") {
      const scope = new URL(req.url).searchParams.get("scope");

      if (scope !== "public") {
        const bloqueio = await exigirAcesso();
        if (bloqueio) return bloqueio;
      }

      const settings = await loadAgentSettings();
      return Response.json(scope === "public" ? toPublicShape(settings) : toAdminShape(settings), {
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (req.method === "PUT" || req.method === "POST") {
      const bloqueio = await exigirAcesso();
      if (bloqueio) return bloqueio;

      const body = await req.json().catch(() => ({}));
      const patch: Partial<typeof agentSettings.$inferInsert> = { updatedAt: new Date() };

      if (typeof body.agentName === "string" && body.agentName.trim()) {
        patch.agentName = body.agentName.trim().slice(0, 60);
      }
      if (typeof body.tone === "string" && body.tone.trim()) patch.tone = body.tone.trim();
      if (typeof body.model === "string") patch.model = resolveModel(body.model);
      if (typeof body.goal === "string" && body.goal.trim()) patch.goal = body.goal.trim();
      if (typeof body.greeting === "string" && body.greeting.trim()) patch.greeting = body.greeting.trim();
      if (typeof body.offer === "string") patch.offer = body.offer.trim() || null;
      if (typeof body.instructions === "string") patch.instructions = body.instructions.trim() || null;
      if (typeof body.pausedMessage === "string" && body.pausedMessage.trim()) {
        patch.pausedMessage = body.pausedMessage.trim();
      }
      if (body.active !== undefined) patch.active = toFlag(body.active);
      if (body.captureLeads !== undefined) patch.captureLeads = toFlag(body.captureLeads);

      await loadAgentSettings(); // garante que a linha 1 existe antes do update
      const [updated] = await db
        .update(agentSettings)
        .set(patch)
        .where(eq(agentSettings.id, 1))
        .returning();

      return Response.json(toAdminShape(updated));
    }

    return Response.json({ error: "Método não permitido" }, { status: 405 });
  } catch (error) {
    console.error("agent-config:", error);
    return Response.json({ error: "Não foi possível acessar a configuração do agente." }, { status: 500 });
  }
};

/* O painel manda booleano, o banco guarda 1/0. */
function toFlag(value: unknown): number {
  return value === true || value === 1 || value === "1" || value === "true" ? 1 : 0;
}

export const config: Config = {
  path: "/api/agent-config",
};
