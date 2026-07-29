import { getUser, type User } from "@netlify/identity";

/* Papel que dá acesso às áreas internas do site.

   O cadastro do Netlify Identity começa aberto, então "estar logado" não pode
   ser o critério de acesso: qualquer pessoa poderia criar uma conta e entrar.
   Quem manda aqui é o papel — conta sem ele não abre nenhuma área interna, nem
   lê nenhuma API sensível. O papel é concedido pelo primeiro acesso do dono e
   pelas contas que ele cria na página /acesso. */
export const PAPEL = "gestao";

/* Nome amigável do papel, para as mensagens da página de acesso. */
export const PAPEL_LABEL = "gestão";

export function temAcesso(usuario: User | null | undefined): boolean {
  return Boolean(usuario?.roles?.includes(PAPEL));
}

/* Formato enxuto da sessão para o navegador: nunca devolve token nem metadados. */
export function sessaoPublica(usuario: User) {
  return {
    id: usuario.id,
    email: usuario.email ?? null,
    nome: usuario.name ?? null,
    acesso: temAcesso(usuario),
  };
}

const SEM_CACHE = { "Cache-Control": "no-store" };

/* Porteiro das funções: devolve a resposta de bloqueio ou null quando pode seguir.

   O 401 diz "faça login" e o 403 diz "sua conta não tem permissão" — as telas
   usam essa diferença para mandar o visitante ao lugar certo. */
export async function exigirAcesso(): Promise<Response | null> {
  const usuario = await getUser();

  if (!usuario) {
    return Response.json(
      { error: "Faça login para acessar esta área.", login: "/acesso" },
      { status: 401, headers: SEM_CACHE },
    );
  }

  if (!temAcesso(usuario)) {
    return Response.json(
      { error: "Sua conta não tem permissão para esta área.", login: "/acesso" },
      { status: 403, headers: SEM_CACHE },
    );
  }

  return null;
}
