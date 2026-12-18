import { adminDaPlataforma } from "@/lib/portal-admin.server";

/** Notificação entregue a "Minhas tarefas" do Portal Pharmédice (mesmo formato em todas as plataformas). */
export type NotificacaoPortal = {
  id: string;
  titulo: string;
  detalhe: string | null;
  criada_em: string;
  lida: boolean;
  /** Caminho desta plataforma que abre o assunto da notificação. */
  link: string;
};

type Admin = ReturnType<typeof adminDaPlataforma>;

async function idDoEmail(db: Admin, email: string): Promise<string | null> {
  const alvo = email.toLowerCase();
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const achado = data.users.find((u) => (u.email ?? "").toLowerCase() === alvo);
    if (achado) return achado.id;
    if (data.users.length < 1000) return null;
  }
  return null;
}

// Últimas notificações da pessoa (as mesmas que apareciam no sino desta plataforma).
export async function notificacoesDoEmail(email: string): Promise<NotificacaoPortal[]> {
  const db = adminDaPlataforma();
  const id = await idDoEmail(db, email);
  if (!id) return [];
  const { data, error } = await db
    .from("notifications")
    .select("id, title, body, created_at, read_at")
    .eq("user_id", id)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []).map((n) => ({
    id: n.id,
    titulo: n.title,
    detalhe: n.body,
    criada_em: n.created_at,
    lida: !!n.read_at,
    link: "/documentos/workflows",
  }));
}

export async function marcarNotificacoesLidas(email: string, ids: string[]): Promise<void> {
  const db = adminDaPlataforma();
  const id = await idDoEmail(db, email);
  if (!id) return;
  let q = db
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", id)
    .is("read_at", null);
  if (ids.length) q = q.in("id", ids);
  const { error } = await q;
  if (error) throw error;
}
