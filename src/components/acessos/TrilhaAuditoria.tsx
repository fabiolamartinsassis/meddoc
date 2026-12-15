import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { ACOES_AUDITORIA, MODULOS_AUDITORIA, intervaloAuditoria, rotuloModulo, tabelasDoModulo } from "@/lib/auditoria";

type Pessoa = { id: string; full_name: string | null; email: string };
const POR_PAGINA = 30;

export function TrilhaAuditoria() {
  const [filtro, setFiltro] = useState({ module: "todos", action: "todas", actor: "todos", inicio: "", fim: "" });
  const [page, setPage] = useState(0);
  const mudar = (key: keyof typeof filtro, value: string) => { setFiltro({ ...filtro, [key]: value }); setPage(0); };
  const pessoas = useQuery({ queryKey: ["auditoria_pessoas"], queryFn: async () => {
    const r = await supabase.from("profiles").select("id, full_name, email").order("full_name");
    if (r.error) throw r.error; return r.data as Pessoa[];
  } });
  const lista = pessoas.data ?? [];
  const { data, error, isPending, refetch, isFetching } = useQuery({ queryKey: ["auditoria", filtro, page], queryFn: async () => {
    const periodo = intervaloAuditoria(filtro.inicio, filtro.fim);
    let q = supabase.from("audit_log").select("*", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(page * POR_PAGINA, page * POR_PAGINA + POR_PAGINA - 1);
    if (filtro.module !== "todos") q = q.in("table_name", tabelasDoModulo(filtro.module));
    if (filtro.action !== "todas") q = q.eq("action", filtro.action);
    if (filtro.actor === "sistema") q = q.is("user_id", null);
    else if (filtro.actor !== "todos") q = q.eq("user_id", filtro.actor);
    if (periodo.inicio) q = q.gte("created_at", periodo.inicio);
    if (periodo.fim) q = q.lt("created_at", periodo.fim);
    const r = await q; if (r.error) throw r.error; return { rows: r.data, count: r.count ?? 0 };
  }, retry: false });
  const nome = (id: string | null, email: string | null) => {
    if (!id) return email ?? "Sistema";
    const p = lista.find((x) => x.id === id);
    return p?.full_name || p?.email || email || "Usuário não disponível";
  };
  return <section className="mt-2" aria-label="Trilha de auditoria"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold text-primary">Trilha de auditoria</h2><Button variant="outline" size="icon" title="Atualizar auditoria" aria-label="Atualizar auditoria" disabled={isFetching} onClick={() => refetch()}><RotateCcw /></Button></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <div><Label htmlFor="audit-module">Módulo</Label><Select value={filtro.module} onValueChange={(v) => mudar("module", v)}><SelectTrigger id="audit-module"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os módulos</SelectItem>{MODULOS_AUDITORIA.map((m) => <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>)}</SelectContent></Select></div>
      <div><Label htmlFor="audit-action">Ação</Label><Select value={filtro.action} onValueChange={(v) => mudar("action", v)}><SelectTrigger id="audit-action"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todas">Todas as ações</SelectItem>{Object.entries(ACOES_AUDITORIA).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
      <div><Label htmlFor="audit-actor">Usuário</Label><Select value={filtro.actor} onValueChange={(v) => mudar("actor", v)}><SelectTrigger id="audit-actor"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os usuários</SelectItem><SelectItem value="sistema">Sistema</SelectItem>{lista.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>)}</SelectContent></Select></div>
      <div><Label htmlFor="audit-start">Data inicial</Label><Input id="audit-start" type="date" value={filtro.inicio} onChange={(e) => mudar("inicio", e.target.value)} /></div><div><Label htmlFor="audit-end">Data final</Label><Input id="audit-end" type="date" value={filtro.fim} onChange={(e) => mudar("fim", e.target.value)} /></div>
    </div>
    {isPending && <p role="status" className="mt-6 text-muted-foreground">Carregando auditoria…</p>}{error && <p role="alert" className="mt-6 text-destructive">{error.message}</p>}
    {data && <><div className="mt-6 overflow-x-auto"><table className="w-full text-sm"><thead className="border-b text-left text-xs text-muted-foreground"><tr>{["Data e hora (Brasília)", "Responsável", "Módulo", "Ação", "Registro / campos alterados"].map((t) => <th key={t} className="px-3 py-3">{t}</th>)}</tr></thead><tbody>{data.rows.map((r) => {
      const changes = (r.changes ?? {}) as Record<string, unknown>;
      const campos = r.action === "UPDATE" ? Object.keys(changes) : [];
      return <tr key={r.id} className="border-b align-top"><td className="whitespace-nowrap px-3 py-4">{new Date(r.created_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</td><td className="px-3 py-4">{nome(r.user_id, r.user_email)}</td><td className="px-3 py-4">{rotuloModulo(r.table_name)}</td><td className="px-3 py-4">{ACOES_AUDITORIA[r.action as keyof typeof ACOES_AUDITORIA] ?? r.action}</td><td className="max-w-sm px-3 py-4"><details><summary className="cursor-pointer text-muted-foreground">{r.record_id ? r.table_name : "Navegação"}{campos.length ? ` · ${campos.length} campos` : ""}</summary>{r.record_id && <p className="mt-2 break-all">{r.record_id}</p>}{campos.length > 0 && <p className="mt-2 break-words text-xs text-muted-foreground">{campos.join(", ")}</p>}{Object.keys(changes).length > 0 && <pre className="mt-2 whitespace-pre-wrap break-words text-xs">{JSON.stringify(changes, null, 2)}</pre>}</details></td></tr>;
    })}{!data.rows.length && <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">Nenhum registro neste período.</td></tr>}</tbody></table></div><div className="mt-4 flex items-center justify-between gap-3 text-sm"><span>{data.count} registros · Página {page + 1}</span><div className="flex gap-2"><Button size="icon" variant="outline" aria-label="Página anterior da auditoria" title="Página anterior" disabled={!page || isFetching} onClick={() => setPage(page - 1)}><ChevronLeft /></Button><Button size="icon" variant="outline" aria-label="Próxima página da auditoria" title="Próxima página" disabled={(page + 1) * POR_PAGINA >= data.count || isFetching} onClick={() => setPage(page + 1)}><ChevronRight /></Button></div></div></>}
  </section>;
}
