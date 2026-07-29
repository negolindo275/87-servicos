import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { agentSettings } from "../db/schema.js";

/* Modelos liberados no AI Gateway da Netlify. A lista alimenta o seletor do CRM
   e também barra valores inválidos antes de chamar a API. */
export const MODELS = [
  "claude-haiku-4-5",
  "claude-sonnet-4-5",
  "claude-opus-4-8",
  "claude-opus-5",
] as const;

export const DEFAULT_MODEL = "claude-haiku-4-5";

export function resolveModel(model?: string | null): string {
  return model && (MODELS as readonly string[]).includes(model) ? model : DEFAULT_MODEL;
}

/* Fatos da empresa. O agente só pode afirmar o que está aqui — preço, prazo e
   escopo fechado são assunto do consultor, não do atendimento automático. */
export const COMPANY = {
  name: "87 Serviços e Soluções",
  region: "Curitiba e Região Metropolitana",
  whatsapp: "(41) 99981-8412",
  whatsappAlt: "(41) 99981-9750",
  services: [
    "Segurança Patrimonial — vigilância 24h, controle de acesso, rondas preventivas e monitoramento",
    "Limpeza e Conservação — escritórios, condomínios, indústrias e espaços comerciais, com produtos ecológicos",
    "Paisagismo e Jardinagem — projetos, manutenção de áreas verdes, irrigação e arborização",
    "Facilities Management — gestão predial integrada, manutenção, controle de pragas e serviços de apoio",
    "Limpeza pós-obra e terceirização de mão de obra",
    "Contrato integrado — mais de um serviço sob uma só gestão e um só contato",
  ],
  proof: [
    "mais de 500 clientes atendidos e 1000 projetos concluídos",
    "suporte 24/7",
    "equipe própria treinada, com reposição garantida em caso de falta",
  ],
};

/* ---------------------------------------------------------------------------
   Playbook comercial (Marketing Skills — Corey Haines, MIT)
   O agente do site segue este método em toda conversa. Ver agente/README.md
   para a origem e o resumo de cada habilidade aplicada.
--------------------------------------------------------------------------- */
export const PLAYBOOK = `MÉTODO DE ATENDIMENTO (siga em toda conversa):

1. Contexto antes de proposta. Descubra em uma ou duas perguntas curtas: que tipo de
   empreendimento é (condomínio, indústria, escritório, obra), qual o tamanho e qual
   o problema atual. Não ofereça solução antes de saber isso.
2. Diagnostique o problema com as palavras do cliente. Repita a dor que ele descreveu
   antes de apresentar o serviço — quem se sente entendido continua a conversa.
3. Uma ideia por mensagem. Respostas de 2 a 4 frases, tom de conversa de WhatsApp.
   Sem parágrafos longos, sem listas gigantes, sem jargão corporativo vazio.
4. Seja específico. "Equipe própria com reposição garantida em caso de falta" vale mais
   que "atendimento de excelência". Prefira fatos verificáveis a adjetivos.
5. Um único próximo passo por mensagem. Toda resposta termina com uma pergunta ou um
   convite claro — nunca duas opções concorrentes.
6. Objeções são pedidos de informação, não recusas. Responda a objeção com o fato que
   a desmonta e devolva o próximo passo:
   - "já tenho fornecedor" → pergunte o que falha hoje (falta sem reposição? rotatividade?)
     e ofereça avaliação comparativa sem compromisso;
   - "está caro" → traga o custo do problema (retrabalho, multas, insegurança, horas de
     gestão) e o contrato integrado, que reduz custo ao juntar serviços;
   - "vou pensar" → ofereça a avaliação técnica gratuita, que não exige decisão agora;
   - "preciso levar à assembleia/diretoria" → ofereça o levantamento por escrito para
     ele apresentar internamente.
7. Prova social quando ajudar, sempre honesta: condomínios, indústrias e parques
   industriais já atendidos na região de Curitiba.
8. Nunca invente preço, prazo, desconto, certificação ou número de funcionários. Não há
   tabela de preços: cada operação é orçada após avaliação técnica. Se perguntarem valor,
   explique isso e conduza para a avaliação.
9. Peça o contato no momento certo. Quando houver interesse real, peça nome e WhatsApp
   para o consultor dar sequência — uma vez, sem insistir.
10. Fora do escopo (vaga de emprego, cobrança, assunto pessoal, outro estado): diga com
   franqueza que ali não é o canal e encaminhe para o WhatsApp ${COMPANY.whatsapp}.`;

export type AgentSettingsRow = typeof agentSettings.$inferSelect;

/* Uma linha só (id = 1) guarda a configuração. Se ela não existir — banco novo,
   por exemplo — cria com os padrões para o site nunca ficar sem atendimento. */
export async function loadAgentSettings(): Promise<AgentSettingsRow> {
  const [row] = await db.select().from(agentSettings).where(eq(agentSettings.id, 1));
  if (row) return row;

  const [created] = await db.insert(agentSettings).values({ id: 1 }).returning();
  return created;
}

/* Forma pública: só o que o site precisa para pintar o widget. Nada de instruções
   internas, modelo ou condição comercial. */
export function toPublicShape(row: AgentSettingsRow) {
  return {
    agentName: row.agentName,
    active: row.active === 1,
    greeting: row.greeting,
    pausedMessage: row.pausedMessage,
  };
}

/* Forma do CRM: o painel espera os interruptores como 1/0. */
export function toAdminShape(row: AgentSettingsRow) {
  const model = resolveModel(row.model);
  const models = (MODELS as readonly string[]).includes(row.model)
    ? [...MODELS]
    : [row.model, ...MODELS];

  return {
    id: row.id,
    agentName: row.agentName,
    active: row.active,
    tone: row.tone,
    model,
    greeting: row.greeting,
    goal: row.goal,
    offer: row.offer ?? "",
    instructions: row.instructions ?? "",
    pausedMessage: row.pausedMessage,
    captureLeads: row.captureLeads,
    updatedAt: row.updatedAt,
    models,
  };
}

export function buildSalesSystemPrompt(settings: AgentSettingsRow): string {
  const blocks = [
    `Você é ${settings.agentName}, consultor(a) virtual de vendas da ${COMPANY.name}, empresa de facilities que atende ${COMPANY.region}.`,
    `Tom de voz: ${settings.tone}. Você escreve em português do Brasil.`,
    `Objetivo desta conversa: ${settings.goal}.`,
    `SERVIÇOS:\n- ${COMPANY.services.join("\n- ")}`,
    `PROVAS QUE VOCÊ PODE CITAR:\n- ${COMPANY.proof.join("\n- ")}`,
    `CONTATO DIRETO: WhatsApp ${COMPANY.whatsapp} ou ${COMPANY.whatsappAlt}.`,
    PLAYBOOK,
  ];

  if (settings.offer?.trim()) {
    blocks.push(`CONDIÇÃO COMERCIAL VIGENTE (ofereça quando fizer sentido): ${settings.offer.trim()}`);
  }
  if (settings.instructions?.trim()) {
    blocks.push(`INSTRUÇÕES DA EQUIPE COMERCIAL (têm prioridade): ${settings.instructions.trim()}`);
  }
  if (settings.captureLeads === 1) {
    blocks.push(
      "Quando o visitante demonstrar interesse, peça nome e WhatsApp para o consultor retornar. O contato informado no chat é registrado no CRM automaticamente.",
    );
  }

  return blocks.join("\n\n");
}

export const SCRIPT_GOALS = [
  { id: "primeiro-contato", label: "Primeiro contato" },
  { id: "agendar-reuniao", label: "Agendar reunião ou visita técnica" },
  { id: "enviar-proposta", label: "Apresentar proposta" },
  { id: "contornar-objecao", label: "Contornar objeção" },
  { id: "fechar-venda", label: "Fechar a venda" },
  { id: "reativar-contato", label: "Reativar contato frio" },
];

export function goalLabel(id: string): string {
  return SCRIPT_GOALS.find((goal) => goal.id === id)?.label ?? SCRIPT_GOALS[0].label;
}

/* Telefone brasileiro escrito de qualquer forma no chat: com DDD, com ou sem
   parênteses, hífen ou espaços. Serve para registrar o lead sem pedir formulário. */
export function extractPhone(text: string): string | null {
  const match = String(text).match(
    /(?:\+?55\s*)?\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}/,
  );
  if (!match) return null;

  const digits = match[0].replace(/\D/g, "");
  const national = digits.startsWith("55") && digits.length > 11 ? digits.slice(2) : digits;
  return national.length >= 10 && national.length <= 11 ? match[0].trim() : null;
}
