-- Migração de linha de base (baseline).
--
-- As duas migrações anteriores foram recuperadas do próprio banco e não trazem
-- snapshot.json, então o gerador de migrações não tinha estado anterior para
-- comparar e emitiu um "criar tudo" — que quebrava o deploy com
-- 'relation "agent_settings" already exists', porque as tabelas já existem no
-- banco de produção e em toda ramificação de pré-visualização criada a partir
-- dele. Esta migração descreve exatamente o mesmo estado, mas de forma
-- idempotente: não faz nada num banco que já tem as tabelas e cria tudo num
-- banco novo.
--
-- Só há CREATE TABLE IF NOT EXISTS e um INSERT com ON CONFLICT aqui: nada de
-- blocos DO/EXCEPTION nem de aspas em dólar ($$), que dependem de como o
-- executor de migrações separa os comandos do arquivo. Cada chave estrangeira
-- é declarada dentro do CREATE TABLE, com o mesmo nome que já existe no banco,
-- então ela nasce junto com a tabela nova e nunca é adicionada duas vezes.
--
-- O snapshot.json ao lado deste arquivo passa a ser a linha de base das
-- próximas migrações, que voltam a ser diferenças de verdade.

CREATE TABLE IF NOT EXISTS "agent_settings" (
	"id" serial PRIMARY KEY,
	"agent_name" text DEFAULT 'Ana' NOT NULL,
	"active" integer DEFAULT 1 NOT NULL,
	"tone" text DEFAULT 'consultivo' NOT NULL,
	"model" text DEFAULT 'claude-haiku-4-5' NOT NULL,
	"greeting" text DEFAULT 'Olá! Sou a Ana, consultora virtual da 87 Serviços e Soluções. Me conte o que você precisa que eu já indico a melhor solução.' NOT NULL,
	"goal" text DEFAULT 'agendar uma avaliação técnica gratuita com um consultor' NOT NULL,
	"offer" text,
	"instructions" text,
	"paused_message" text DEFAULT 'Nosso atendimento automático está temporariamente pausado. Fale agora com um consultor pelo WhatsApp (41) 99981-8412.' NOT NULL,
	"capture_leads" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "chat_messages" (
	"id" serial PRIMARY KEY,
	"session_id" text NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "employees" (
	"id" serial PRIMARY KEY,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"pin" text NOT NULL UNIQUE,
	"active" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "leads" (
	"id" serial PRIMARY KEY,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"company" text,
	"service" text,
	"message" text NOT NULL,
	"source" text DEFAULT 'site' NOT NULL,
	"status" text DEFAULT 'novo' NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sales_scripts" (
	"id" serial PRIMARY KEY,
	"lead_id" integer,
	"goal" text DEFAULT 'fechar-venda' NOT NULL,
	"contact_name" text,
	"phone" text,
	"business_type" text,
	"service_interest" text,
	"notes" text,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "sales_scripts_lead_id_leads_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "time_clock_entries" (
	"id" serial PRIMARY KEY,
	"employee_id" integer NOT NULL,
	"type" text NOT NULL,
	"timestamp" timestamp DEFAULT now(),
	CONSTRAINT "time_clock_entries_employee_id_employees_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id")
);
--> statement-breakpoint
INSERT INTO "agent_settings" ("id") VALUES (1) ON CONFLICT DO NOTHING;
