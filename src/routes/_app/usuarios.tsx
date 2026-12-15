import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { RefreshCw, Save, Trash2 } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { buscarColaboradoresMedrhd } from "@/lib/medrhd/colaboradores.functions";
import { novosCadastros } from "@/lib/medrhd/sync";
import { supabase } from "@/integrations/supabase/client";
import { canAssignUserRole, canManageUserTarget, ROLE_LABELS, type AppRole } from "@/lib/access";
import { managedUsersQuery } from "@/lib/users-data";
import { canRemoveManagedUser, filterManagedUsers, userFormError, type ManagedUser } from "@/lib/users";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/_app/usuarios")({
  head: () => ({ meta: [
    { title: "Usuários e permissões — MEDGES" },
    { name: "description", content: "Cadastro e gestão de usuários, perfis e situação de acesso ao MEDGES." },
    { property: "og:title", content: "Usuários e permissões — MEDGES" },
    { property: "og:description", content: "Cadastro e gestão de usuários, perfis e situação de acesso ao MEDGES." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: UsersPage,
});

type Form = { id: string | null; registrationId: string | null; email: string; full_name: string; cargo: string; setor: string; active: boolean; role: AppRole; existingDirector: boolean };

function UsersPage() {
  const { roles, user } = useAuth();
  const perms = usePermissions();
  const permitted = perms.can("usuarios", roles);
  const qc = useQueryClient();
  const { data: people = [], isPending, error } = useQuery({ ...managedUsersQuery, enabled: permitted });
  const [form, setForm] = useState<Form | null>(null);
  const [search, setSearch] = useState("");
  const [removing, setRemoving] = useState<ManagedUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const buscarMedrhd = useServerFn(buscarColaboradoresMedrhd);
  if (!permitted) return <p className="text-muted-foreground">Acesso restrito.</p>;
  const shown = filterManagedUsers(people, search);
  const canEditUser = (p: ManagedUser) => !error && canManageUserTarget(roles, p.roles);
  const refresh = () => { for (const key of ["managed-users", "user_roles", "profiles", "employees"]) void qc.invalidateQueries({ queryKey: [key] }); };
  const edit = (p: ManagedUser) => setForm({ id: p.id, registrationId: p.registrationId, email: p.email, full_name: p.full_name, cargo: p.cargo, setor: p.setor, active: p.active, role: p.role, existingDirector: p.roles.includes("alta_direcao") });
  const save = async () => {
    if (!form || busy) return;
    const validation = userFormError(form, form.existingDirector);
    if (validation) { toast.error(validation); return; }
    if (!canAssignUserRole(roles, form.role, form.email)) { toast.error("Não é permitido atribuir este perfil."); return; }
    setBusy(true);
    try {
      const result = await supabase.rpc("medges_save_user", { _email: form.email.trim().toLowerCase(), _full_name: form.full_name.trim(), _cargo: form.cargo.trim(), _setor: form.setor.trim(), _role: form.role, _active: form.active, ...(form.id ? { _user_id: form.id } : {}), ...(form.registrationId ? { _registration_id: form.registrationId } : {}) });
      if (result.error) throw result.error;
      toast.success(form.id || form.registrationId ? "Usuário atualizado" : "Usuário cadastrado");
      setForm(null); refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar o usuário."); }
    finally { setBusy(false); }
  };
  const sincronizar = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const { colaboradores, error: falha } = await buscarMedrhd();
      if (falha) { toast.error(falha); return; }
      const novos = novosCadastros(colaboradores, people.map((p) => p.email));
      let criados = 0;
      for (const n of novos) {
        const r = await supabase.rpc("medges_save_user", { _email: n.email, _full_name: n.full_name, _cargo: n.cargo, _setor: n.setor, _role: n.role, _active: n.active });
        if (!r.error) criados++;
      }
      toast.success(`${colaboradores.length} colaboradores lidos do MEDRHD; ${criados} novos cadastrados.`);
      refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível sincronizar."); }
    finally { setSyncing(false); }
  };
  const remove = async () => {
    if (!removing || busy || !user || !canRemoveManagedUser(removing, user.id, roles)) return;
    setBusy(true);
    try {
      const result = await supabase.rpc("medges_remove_user", { _email: removing.email, ...(removing.id ? { _user_id: removing.id } : {}), ...(removing.registrationId ? { _registration_id: removing.registrationId } : {}) });
      if (result.error) throw result.error;
      toast.success("Acesso excluído"); setRemoving(null); refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível excluir o acesso."); }
    finally { setBusy(false); }
  };

  return <>
    <PageHeader title="Usuários e permissões" />
    <div className="mb-6 flex flex-wrap items-end gap-3"><div className="w-full max-w-sm space-y-1"><Label htmlFor="buscar-usuario">Pesquisar usuário</Label><Input id="buscar-usuario" value={search} onChange={(e) => setSearch(e.target.value)} /></div><Button variant="outline" disabled={syncing || isPending || !!error} onClick={() => void sincronizar()}><RefreshCw className={syncing ? "animate-spin" : ""} />{syncing ? "Buscando no MEDRHD…" : "Buscar colaboradores do MEDRHD"}</Button></div>
    {isPending && <p role="status" className="mb-4 text-muted-foreground">Carregando usuários…</p>}
    {error && <p role="alert" className="mb-4 text-destructive">Não foi possível carregar os usuários. {error.message}</p>}
    {!isPending && !error && <div className="overflow-x-auto rounded-md border bg-card shadow-soft"><Table>
      <TableHeader><TableRow><TableHead>Nome completo</TableHead><TableHead>Login</TableHead><TableHead>Setor</TableHead><TableHead>Perfil</TableHead><TableHead>Situação</TableHead><TableHead /></TableRow></TableHeader>
      <TableBody>{shown.map((p) => <TableRow key={p.id ?? p.registrationId}>
        <TableCell className="font-medium">{p.full_name || "—"}</TableCell><TableCell>{p.email}</TableCell><TableCell>{p.setor || "—"}</TableCell><TableCell>{ROLE_LABELS[p.role]}</TableCell>
        <TableCell>{p.pending ? <><span className="block text-muted-foreground">Aguardando primeiro acesso</span>{!p.active && <span className="text-destructive">Inativo</span>}</> : p.active ? "Ativo" : <span className="text-destructive">Inativo</span>}</TableCell>
        <TableCell className="whitespace-nowrap text-right">
          <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive" aria-label={`Excluir acesso de ${p.full_name || p.email}`} title="Excluir acesso" disabled={!user || !canRemoveManagedUser(p, user.id, roles)} onClick={() => setRemoving(p)}><Trash2 /></Button>
        </TableCell>
      </TableRow>)}{!shown.length && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Nenhum usuário encontrado.</TableCell></TableRow>}</TableBody>
    </Table></div>}
    <Dialog open={!!form} onOpenChange={(open) => { if (!open && !busy) setForm(null); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>{form?.id || form?.registrationId ? "Editar usuário" : "Novo usuário"}</DialogTitle></DialogHeader>
      {form && <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className="space-y-1"><Label htmlFor="u-nome">Nome completo</Label><Input id="u-nome" required maxLength={120} value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="u-email">Login</Label><Input id="u-email" type="email" required readOnly={!!form.id || !!form.registrationId} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="u-cargo">Cargo</Label><Input id="u-cargo" maxLength={200} value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="u-setor">Setor</Label><Input id="u-setor" maxLength={120} value={form.setor} onChange={(e) => setForm({ ...form, setor: e.target.value })} /></div>
        <div className="space-y-1"><Label htmlFor="u-perfil">Perfil</Label>{form.existingDirector ? <Input id="u-perfil" value="Diretor" readOnly /> : <Select value={form.role} disabled={form.id === user?.id} onValueChange={(v) => setForm({ ...form, role: v as AppRole })}><SelectTrigger id="u-perfil"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(ROLE_LABELS).filter(([key]) => key !== "alta_direcao").map(([key, label]) => <SelectItem key={key} value={key} disabled={!canAssignUserRole(roles, key as AppRole, form.email)}>{label}</SelectItem>)}</SelectContent></Select>}</div>
        <label className="flex items-center gap-2 text-sm"><Switch aria-label="Usuário ativo" checked={form.active} disabled={form.id === user?.id || form.existingDirector} onCheckedChange={(active) => setForm({ ...form, active })} />Ativo</label>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setForm(null)}>Cancelar</Button><Button type="submit" disabled={busy}><Save />{busy ? "Salvando…" : "Salvar"}</Button></div>
      </form>}
    </DialogContent></Dialog>
    <AlertDialog open={!!removing} onOpenChange={(open) => { if (!open && !busy) setRemoving(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Excluir acesso</AlertDialogTitle><AlertDialogDescription>O acesso de {removing?.full_name || removing?.email} será excluído. Projetos, atribuições e histórico serão preservados.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel><Button variant="destructive" disabled={busy} onClick={() => void remove()}><Trash2 />{busy ? "Excluindo…" : "Excluir"}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>;
}
