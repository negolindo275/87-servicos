import type { Config } from "@netlify/functions";
import { and, eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { employees, timeClockEntries } from "../../db/schema.js";
import { exigirAcesso } from "../../lib/auth.js";

const TYPES = ["entrada", "saida"];

/* Registro de ponto: duas camadas. O dispositivo precisa da sessão de acesso
   interno (a mesma que abre a página /ponto), e o PIN do funcionário identifica
   e autentica quem está batendo. Assim ninguém registra ponto de fora. */
export default async (req: Request) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Método não permitido" }, { status: 405 });
  }

  const bloqueio = await exigirAcesso();
  if (bloqueio) return bloqueio;

  try {
    const body = await req.json().catch(() => ({}));
    const employeeId = Number(body.employeeId);
    const pin = String(body.pin ?? "").trim();
    const type = String(body.type ?? "");

    if (!Number.isInteger(employeeId) || employeeId <= 0 || !pin) {
      return Response.json({ error: "Selecione o funcionário e informe o PIN." }, { status: 400 });
    }
    if (!TYPES.includes(type)) {
      return Response.json({ error: "Tipo de registro inválido." }, { status: 400 });
    }

    const [employee] = await db
      .select({ id: employees.id, name: employees.name })
      .from(employees)
      .where(and(eq(employees.id, employeeId), eq(employees.pin, pin), eq(employees.active, 1)))
      .limit(1);

    if (!employee) {
      return Response.json({ error: "PIN incorreto para o funcionário selecionado." }, { status: 401 });
    }

    const [entry] = await db
      .insert(timeClockEntries)
      .values({ employeeId: employee.id, type })
      .returning();

    return Response.json({
      success: true,
      employee: employee.name,
      type,
      timestamp: entry.timestamp,
    }, { status: 201 });
  } catch (error) {
    console.error("ponto:", error);
    return Response.json({ error: "Não foi possível registrar o ponto agora." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/ponto",
};
