import { createFileRoute } from "@tanstack/react-router";

const SEM_CACHE = { "Cache-Control": "no-store" };

async function passeDoPedido(request: Request) {
  const m = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "");
  if (!m?.[1])
    return {
      erro: Response.json({ error: "Não autorizado" }, { status: 401, headers: SEM_CACHE }),
    };
  const { conferirPassePortal } = await import("@/lib/portal-sso");
  const { chavePublicaDoPortal } = await import("@/lib/portal-chave.server");
  let chave: Awaited<ReturnType<typeof chavePublicaDoPortal>>;
  try {
    chave = await chavePublicaDoPortal();
  } catch {
    return {
      erro: Response.json({ error: "Portal indisponível" }, { status: 503, headers: SEM_CACHE }),
    };
  }
  const passe = await conferirPassePortal(m[1], chave);
  if (!passe)
    return {
      erro: Response.json({ error: "Não autorizado" }, { status: 401, headers: SEM_CACHE }),
    };
  return { email: passe.sub };
}

// Minhas tarefas do Portal Pharmédice: o servidor do portal manda o passe do login único
// (emitido pelo MEDRHD só se a matriz liberar esta plataforma) e recebe as notificações
// daquele e-mail nesta plataforma (GET), ou marca algumas como lidas (POST { ids }).
export const Route = createFileRoute("/api/public/portal/notificacoes")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const r = await passeDoPedido(request);
        if ("erro" in r) return r.erro;
        try {
          const { notificacoesDoEmail } = await import("@/lib/portal-notificacoes.server");
          return Response.json(
            { notificacoes: await notificacoesDoEmail(r.email) },
            { headers: SEM_CACHE },
          );
        } catch (e) {
          console.error("[portal-notificacoes]", e instanceof Error ? e.message : e);
          return Response.json(
            { error: "Consulta indisponível" },
            { status: 500, headers: SEM_CACHE },
          );
        }
      },
      POST: async ({ request }) => {
        const r = await passeDoPedido(request);
        if ("erro" in r) return r.erro;
        const corpo = (await request.json().catch(() => null)) as { ids?: unknown } | null;
        const ids = Array.isArray(corpo?.ids)
          ? corpo.ids
              .filter((i): i is string => typeof i === "string" && i.length <= 100)
              .slice(0, 200)
          : [];
        try {
          const { marcarNotificacoesLidas } = await import("@/lib/portal-notificacoes.server");
          await marcarNotificacoesLidas(r.email, ids);
          return Response.json({ ok: true }, { headers: SEM_CACHE });
        } catch (e) {
          console.error("[portal-notificacoes]", e instanceof Error ? e.message : e);
          return Response.json(
            { error: "Não foi possível marcar" },
            { status: 500, headers: SEM_CACHE },
          );
        }
      },
    },
  },
});
