import type { Config } from "@netlify/functions";
import {
  admin,
  AuthError,
  getIdentityConfig,
  getUser,
  login,
  logout,
  verifyRequestOrigin,
  type User,
} from "@netlify/identity";
import { PAPEL, exigirAcesso, sessaoPublica, temAcesso } from "../../lib/auth.js";

const SEM_CACHE = { "Cache-Control": "no-store" };
const SENHA_MINIMA = 8;

/* Porta de entrada das áreas internas.

   Tudo acontece no servidor: a página /acesso só manda e-mail e senha e recebe
   de volta o estado da sessão. Quem cria a sessão é o Netlify Identity, que
   grava o cookie assinado — o navegador nunca vê token nem senha de volta. */
export default async (req: Request) => {
  try {
    if (req.method === "GET") return await estado();

    if (req.method !== "POST") {
      return Response.json({ error: "Método não permitido" }, { status: 405 });
    }

    // Proteção contra pedido disparado de outro site (CSRF).
    verifyRequestOrigin(req);

    const body = await req.json().catch(() => ({}) as Record<string, unknown>);
    const acao = String((body as Record<string, unknown>).acao ?? "");

    switch (acao) {
      case "entrar":
        return await entrar(body);
      case "sair":
        return await sair();
      case "primeiro-acesso":
        return await primeiroAcesso(body);
      case "minha-senha":
        return await trocarMinhaSenha(body);
      case "equipe-criar":
        return await criarConta(body);
      case "equipe-remover":
        return await removerConta(body);
      default:
        return Response.json({ error: "Ação desconhecida." }, { status: 400 });
    }
  } catch (error) {
    if (error instanceof AuthError && error.status === 403) {
      return Response.json({ error: "Pedido bloqueado por segurança." }, { status: 403 });
    }
    console.error("auth:", error);
    return Response.json({ error: "Não foi possível concluir a operação." }, { status: 500 });
  }
};

/* Estado que a página de acesso lê ao abrir: quem está logado, se o site ainda
   não tem nenhuma conta (primeiro acesso) e, para quem tem permissão, a lista
   de contas da equipe. */
async function estado(): Promise<Response> {
  const identidadeAtiva = getIdentityConfig() !== null;
  const usuario = await getUser();
  const autorizado = temAcesso(usuario);

  return Response.json(
    {
      identidadeAtiva,
      usuario: usuario ? sessaoPublica(usuario) : null,
      precisaPrimeiroAcesso: usuario ? false : await siteSemContas(),
      equipe: autorizado ? await listarEquipe() : null,
    },
    { headers: SEM_CACHE },
  );
}

async function entrar(body: Record<string, unknown>): Promise<Response> {
  const email = texto(body.email).toLowerCase();
  const senha = texto(body.senha);

  if (!email || !senha) {
    return Response.json({ error: "Informe e-mail e senha." }, { status: 400 });
  }

  let usuario: User;
  try {
    usuario = await login(email, senha);
  } catch (error) {
    return respostaDeErro(error, "E-mail ou senha incorretos.");
  }

  // Conta criada por conta própria, sem o papel de acesso, não entra: a sessão
  // é encerrada na hora para o cookie não ficar valendo.
  if (!temAcesso(usuario)) {
    await logout().catch(() => {});
    return Response.json(
      {
        error:
          "Esta conta existe, mas não tem permissão para as áreas internas. Peça a quem administra o site para liberar o acesso.",
      },
      { status: 403, headers: SEM_CACHE },
    );
  }

  return Response.json({ usuario: sessaoPublica(usuario) }, { headers: SEM_CACHE });
}

async function sair(): Promise<Response> {
  await logout().catch(() => {});
  return Response.json({ ok: true }, { headers: SEM_CACHE });
}

/* Primeiro acesso: só funciona enquanto o site não tem nenhuma conta. A
   primeira conta nasce já com o papel de gestão e confirmada, e a partir daí
   este caminho fica fechado para sempre. */
async function primeiroAcesso(body: Record<string, unknown>): Promise<Response> {
  const email = texto(body.email).toLowerCase();
  const senha = texto(body.senha);

  if (!email.includes("@")) {
    return Response.json({ error: "Informe um e-mail válido." }, { status: 400 });
  }
  if (senha.length < SENHA_MINIMA) {
    return Response.json(
      { error: `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.` },
      { status: 400 },
    );
  }
  if (!(await siteSemContas())) {
    return Response.json(
      { error: "O site já tem contas cadastradas. Entre com a sua ou peça acesso a quem administra." },
      { status: 409, headers: SEM_CACHE },
    );
  }

  try {
    await admin.createUser({ email, password: senha, data: { app_metadata: { roles: [PAPEL] } } });
    const usuario = await login(email, senha);
    return Response.json({ usuario: sessaoPublica(usuario) }, { status: 201, headers: SEM_CACHE });
  } catch (error) {
    return respostaDeErro(error, "Não foi possível criar a primeira conta.");
  }
}

async function trocarMinhaSenha(body: Record<string, unknown>): Promise<Response> {
  const bloqueio = await exigirAcesso();
  if (bloqueio) return bloqueio;

  const senha = texto(body.senha);
  if (senha.length < SENHA_MINIMA) {
    return Response.json(
      { error: `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.` },
      { status: 400 },
    );
  }

  const usuario = await getUser();
  if (!usuario) return Response.json({ error: "Sessão expirada." }, { status: 401 });

  try {
    await admin.updateUser(usuario.id, { password: senha });
    return Response.json({ ok: true }, { headers: SEM_CACHE });
  } catch (error) {
    return respostaDeErro(error, "Não foi possível trocar a senha.");
  }
}

async function criarConta(body: Record<string, unknown>): Promise<Response> {
  const bloqueio = await exigirAcesso();
  if (bloqueio) return bloqueio;

  const email = texto(body.email).toLowerCase();
  const senha = texto(body.senha);

  if (!email.includes("@")) {
    return Response.json({ error: "Informe um e-mail válido." }, { status: 400 });
  }
  if (senha.length < SENHA_MINIMA) {
    return Response.json(
      { error: `A senha precisa ter pelo menos ${SENHA_MINIMA} caracteres.` },
      { status: 400 },
    );
  }

  try {
    await admin.createUser({ email, password: senha, data: { app_metadata: { roles: [PAPEL] } } });
    return Response.json({ equipe: await listarEquipe() }, { status: 201, headers: SEM_CACHE });
  } catch (error) {
    return respostaDeErro(error, "Não foi possível criar a conta. O e-mail já pode estar em uso.");
  }
}

async function removerConta(body: Record<string, unknown>): Promise<Response> {
  const bloqueio = await exigirAcesso();
  if (bloqueio) return bloqueio;

  const id = texto(body.id);
  if (!id) return Response.json({ error: "Conta inválida." }, { status: 400 });

  const usuario = await getUser();
  if (usuario?.id === id) {
    return Response.json(
      { error: "Você não pode remover a sua própria conta enquanto está usando o site." },
      { status: 400 },
    );
  }

  try {
    await admin.deleteUser(id);
    return Response.json({ equipe: await listarEquipe() }, { headers: SEM_CACHE });
  } catch (error) {
    return respostaDeErro(error, "Não foi possível remover a conta.");
  }
}

/* O Identity é a fonte da verdade das contas; aqui só sai o necessário para a
   tela: quem é, quando entrou pela última vez e se tem o papel de acesso. */
async function listarEquipe() {
  try {
    const usuarios = await admin.listUsers({ perPage: 100 });
    return usuarios.map((usuario) => ({
      id: usuario.id,
      email: usuario.email ?? null,
      acesso: temAcesso(usuario),
      ultimoAcesso: usuario.lastSignInAt ?? null,
    }));
  } catch (error) {
    console.error("auth (listar equipe):", error);
    return null;
  }
}

async function siteSemContas(): Promise<boolean> {
  try {
    const usuarios = await admin.listUsers({ perPage: 1 });
    return usuarios.length === 0;
  } catch {
    // Sem token de operador (por exemplo, fora do deploy) não há como afirmar
    // que o site está vazio — nesse caso o primeiro acesso não é oferecido.
    return false;
  }
}

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function respostaDeErro(error: unknown, padrao: string): Response {
  if (error instanceof AuthError) {
    const status = error.status && error.status >= 400 && error.status < 500 ? error.status : 400;
    const mensagens: Record<number, string> = {
      401: "E-mail ou senha incorretos.",
      403: "Ação não permitida nas configurações de acesso do site.",
      404: "Conta não encontrada.",
      422: "Dados inválidos. Confira o e-mail e a senha.",
    };
    return Response.json({ error: mensagens[status] ?? padrao }, { status, headers: SEM_CACHE });
  }
  console.error("auth:", error);
  return Response.json({ error: padrao }, { status: 500 });
}

export const config: Config = {
  path: "/api/auth",
};
