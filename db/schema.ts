import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

/* Funcionários habilitados a bater ponto na página /ponto. O PIN é o que
   autentica a batida, por isso é único. */
export const employees = pgTable("employees", {
  id: serial().primaryKey(),
  name: text().notNull(),
  role: text().notNull(),
  pin: text().notNull().unique(),
  active: integer().default(1).notNull(),
});

/* Leads do formulário do site e do agente de vendas. */
export const leads = pgTable("leads", {
  id: serial().primaryKey(),
  name: text().notNull(),
  phone: text().notNull(),
  company: text(),
  service: text(),
  message: text().notNull(),
  source: text().default("site").notNull(),
  status: text().default("novo").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const timeClockEntries = pgTable("time_clock_entries", {
  id: serial().primaryKey(),
  employeeId: integer("employee_id")
    .notNull()
    .references(() => employees.id),
  type: text().notNull(),
  timestamp: timestamp().defaultNow(),
});

/* Controle remoto do agente de vendas: uma única linha (id = 1) que o CRM
   edita e o site lê em cada visita. */
export const agentSettings = pgTable("agent_settings", {
  id: serial().primaryKey(),
  agentName: text("agent_name").default("Ana").notNull(),
  active: integer().default(1).notNull(),
  tone: text().default("consultivo").notNull(),
  model: text().default("claude-haiku-4-5").notNull(),
  greeting: text()
    .default(
      "Olá! Sou a Ana, consultora virtual da 87 Serviços e Soluções. Me conte o que você precisa que eu já indico a melhor solução.",
    )
    .notNull(),
  goal: text().default("agendar uma avaliação técnica gratuita com um consultor").notNull(),
  offer: text(),
  instructions: text(),
  pausedMessage: text("paused_message")
    .default(
      "Nosso atendimento automático está temporariamente pausado. Fale agora com um consultor pelo WhatsApp (41) 99981-8412.",
    )
    .notNull(),
  captureLeads: integer("capture_leads").default(1).notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

/* Histórico das conversas do site, exibido na aba "Conversas" do CRM. */
export const chatMessages = pgTable("chat_messages", {
  id: serial().primaryKey(),
  sessionId: text("session_id").notNull(),
  role: text().notNull(),
  content: text().notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

/* Scripts de abordagem gerados no CRM para envio por WhatsApp. */
export const salesScripts = pgTable("sales_scripts", {
  id: serial().primaryKey(),
  leadId: integer("lead_id").references(() => leads.id),
  goal: text().default("fechar-venda").notNull(),
  contactName: text("contact_name"),
  phone: text(),
  businessType: text("business_type"),
  serviceInterest: text("service_interest"),
  notes: text(),
  content: text().notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});
