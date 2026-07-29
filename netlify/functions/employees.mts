import type { Config } from "@netlify/functions";
import { asc, eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { employees } from "../../db/schema.js";

/* Lista de funcionários do seletor do ponto eletrônico. O PIN nunca sai daqui. */
export default async (req: Request) => {
  if (req.method !== "GET") {
    return Response.json({ error: "Método não permitido" }, { status: 405 });
  }

  try {
    const rows = await db
      .select({ id: employees.id, name: employees.name, role: employees.role })
      .from(employees)
      .where(eq(employees.active, 1))
      .orderBy(asc(employees.name));

    return Response.json(rows, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("employees:", error);
    return Response.json({ error: "Não foi possível carregar os funcionários." }, { status: 500 });
  }
};

export const config: Config = {
  path: "/api/employees",
};
