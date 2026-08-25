# Agente de vendas do site

O site tem um agente de IA que atende o visitante em duas superfícies da página
inicial — a seção **Consultor** e a bolha flutuante no canto — compartilhando a
mesma conversa. Quem controla o agente é a equipe comercial, pelo
**Centro de Comando** em `/crm`, sem precisar publicar nada no site.

## Onde cada coisa fica

| Arquivo | Papel |
|---|---|
| `lib/agent.ts` | Cérebro do agente: fatos da empresa, playbook comercial, modelos liberados e montagem do prompt |
| `netlify/functions/chat.mts` | Responde o visitante (`/api/chat`) e registra a conversa |
| `netlify/functions/agent-config.mts` | Lê e grava a configuração (`/api/agent-config`) |
| `netlify/functions/sales-script.mts` | Criador de scripts de WhatsApp do CRM (`/api/sales-script`) |
| `crm.html` | Painel de controle: agente, scripts, leads e conversas |

## O que a equipe controla em `/crm`

- **Ligar e desligar o atendimento.** Com o agente pausado, o site passa a exibir
  apenas a mensagem de pausa com o WhatsApp — nenhuma resposta automática.
- **Nome, tom de voz, objetivo da conversa e mensagem de abertura.**
- **Condição comercial vigente** e **instruções extras**, que entram no prompt e
  têm prioridade sobre o playbook.
- **Modelo de IA** entre os liberados no AI Gateway da Netlify.
- **Captura automática de lead** quando o visitante escreve um telefone no chat.

Toda mudança salva vale na próxima mensagem, para todos os visitantes.

## O playbook comercial

O método que o agente segue está em `PLAYBOOK`, dentro de `lib/agent.ts`: descobrir
o contexto antes de propor, diagnosticar a dor com as palavras do cliente, uma ideia
por mensagem, especificidade em vez de adjetivo, um único próximo passo por resposta,
objeção tratada como pedido de informação, prova social honesta e nada de preço ou
prazo inventado. O mesmo playbook orienta o criador de scripts do CRM, para que a
abordagem no WhatsApp tenha a mesma linha do atendimento do site.

Esse método é a adaptação, para o contexto da 87 Serviços e Soluções, do agente de
marketing enviado pela equipe — **Marketing Skills**, de Corey Haines
([coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills),
licença MIT). A definição original está em `agente/marketing-skills/`, com o catálogo
de habilidades (`README.md`), as diretrizes do agente (`AGENTS.md`) e a licença.
Foram mantidos apenas esses três arquivos: o restante do pacote enviado (`VERSIONS.md`,
`CONTRIBUTING.md` e os scripts de validação) trata da manutenção do repositório de
origem e não descreve o agente.

O pacote enviado não incluía a pasta `skills/` do projeto original, então as
habilidades que valem hoje para o site são as destiladas no playbook — vendas
consultivas, copy de conversão e tratamento de objeções. Para ampliar o repertório
(SEO, e-mail, anúncios, retenção), o caminho é acrescentar as habilidades desejadas
ao playbook ou às **instruções extras** no CRM.
