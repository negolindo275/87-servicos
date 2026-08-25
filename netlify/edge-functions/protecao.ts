import type { Config } from "@netlify/edge-functions";
import { getUser } from "@netlify/identity";
import { temAcesso } from "../../lib/auth.ts";

/* Portaria das áreas internas.

   Roda no edge, antes de o arquivo estático ser entregue: /crm, /admin e /ponto
   só chegam ao navegador de quem tem sessão do Netlify Identity com o papel de
   gestão. Quem não tem é levado para a página de acesso, e o endereço que ele
   tentou abrir volta como destino depois do login.

   Os caminhos com .html entram na mesma regra para que o arquivo não possa ser
   pedido direto, passando por fora do endereço bonito. */
export default async (req: Request) => {
  const usuario = await getUser();

  // Autorizado: nada é devolvido aqui e a página segue o caminho normal.
  if (temAcesso(usuario)) return;

  const { pathname } = new URL(req.url);
  const destino = pathname.replace(/\.html$/, "").replace(/(.+)\/$/, "$1");

  return new Response(null, {
    status: 302,
    headers: {
      Location: `/acesso?destino=${encodeURIComponent(destino)}`,
      "Cache-Control": "no-store",
    },
  });
};

export const config: Config = {
  path: ["/crm", "/crm.html", "/admin", "/admin.html", "/ponto", "/ponto.html"],
};
