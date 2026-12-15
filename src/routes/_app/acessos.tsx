import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { permissionsQuery, usePermissions } from "@/hooks/use-permissions";
import { useAccessControlRules } from "@/hooks/use-access-control-rules";
import { canEditPermissionRole, defaultAllowed, isLocked, MODULES, MODULE_GROUPS, permissionChangeError, ROLE_LABELS, ROLE_ORDER, type AppRole, type PermissionModule } from "@/lib/access";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TrilhaAuditoria } from "@/components/acessos/TrilhaAuditoria";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const TITLE = "Gestão de Acessos — MEDGES";
const DESC = "Matriz de acessos por perfil: defina o que cada perfil pode usar na plataforma.";

export const Route = createFileRoute("/_app/acessos")({
  head: () => ({
    meta: [
      { title: TITLE }, { name: "description", content: DESC },
      { property: "og:title", content: TITLE }, { property: "og:description", content: DESC },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccessPage,
});

const moduleLabel = (m: string) => MODULES.find((x) => x.key === m)?.label ?? m;

function AccessPage() {
  const { roles } = useAuth();
  const perms = usePermissions();
  const rules = useAccessControlRules(perms.can("acessos", roles));
  const qc = useQueryClient();
  const [saving, setSaving] = useState<string | null>(null);
  const rows = perms.rows ?? [];
  if (!perms.can("acessos", roles)) return <p className="text-muted-foreground">Acesso restrito.</p>;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: permissionsQuery.queryKey });
  };
  const valueOf = (role: AppRole, m: PermissionModule) => isLocked(role, m) || (rows.find((r) => r.role === role && r.module === m)?.allowed ?? (m === "documentos_inserir" ? false : defaultAllowed(role, m)));

  const toggle = async (role: AppRole, m: PermissionModule, allowed: boolean) => {
    if (!rules.ready) { toast.error("A edição aguarda a atualização da hierarquia no banco externo."); return; }
    if (!canEditPermissionRole(roles, role)) { toast.error("Você não pode alterar as permissões deste perfil."); return; }
    if (!rows.some((r) => r.role === role && r.module === m)) { toast.error("Esta permissão aguarda atualização no banco externo."); return; }
    const err = permissionChangeError(rows, role, m, allowed);
    if (err) { toast.error(err); return; }
    const key = `${role}:${m}`;
    setSaving(key);
    const prev = qc.getQueryData(permissionsQuery.queryKey);
    qc.setQueryData(permissionsQuery.queryKey, rows.map((r) => (r.role === role && r.module === m ? { ...r, allowed } : r)));
    const { error } = await supabase.from("role_permissions").update({ allowed }).eq("role", role).eq("module", m);
    setSaving(null);
    if (error) { qc.setQueryData(permissionsQuery.queryKey, prev); toast.error(error.message); return; }
    toast.success(`${moduleLabel(m)} — ${ROLE_LABELS[role]}: ${allowed ? "Sim" : "Não"}`);
    refresh();
  };

  const restore = async () => {
    if (!rules.ready) { toast.error("A edição aguarda a atualização da hierarquia no banco externo."); return; }
    // Liga primeiro e desliga depois, para respeitar a regra do último perfil com Gestão de Acessos.
    const changes = rows.filter((r) => canEditPermissionRole(roles, r.role) && !isLocked(r.role, r.module as PermissionModule) && r.allowed !== defaultAllowed(r.role, r.module as PermissionModule))
      .sort((a, b) => Number(a.allowed) - Number(b.allowed));
    for (const r of changes) {
      const { error } = await supabase.from("role_permissions").update({ allowed: !r.allowed }).eq("id", r.id);
      if (error) { toast.error(error.message); refresh(); return; }
    }
    toast.success("Matriz padrão restaurada");
    refresh();
  };

  return (
    <>
      <PageHeader
        title="Gestão de Acessos"
        subtitle="Defina o que cada perfil pode usar. As mudanças valem em até 30 segundos."
        actions={
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="outline" disabled={!rules.ready}>Restaurar padrão</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Restaurar a matriz padrão?</AlertDialogTitle>
                <AlertDialogDescription>As permissões que você pode administrar voltam ao padrão original da plataforma.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={restore}>Restaurar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        }
      />
      {!rules.ready && <p role="status" className="mb-4 text-sm text-warning">{rules.pending ? "Conferindo as regras de controle de acessos…" : "A edição aguarda a atualização da hierarquia de acessos no banco externo."}</p>}
      {!rows.some((r) => r.module === "documentos_inserir") && <p role="status" className="mb-4 text-sm text-warning">A permissão de inserir documentos e hiperlinks aguarda atualização no banco externo.</p>}
      <Tabs defaultValue="permissoes"><TabsList className="mb-6 h-auto flex-wrap"><TabsTrigger value="permissoes">Permissões dos módulos</TabsTrigger><TabsTrigger value="auditoria">Trilha de auditoria</TabsTrigger></TabsList>
      <TabsContent value="auditoria"><TrilhaAuditoria /></TabsContent>
      <TabsContent value="permissoes">
      <div className="space-y-8">
      {MODULE_GROUPS.map((group) => <section key={group.title} aria-label={group.title}>
        <h2 className="mb-3 text-lg font-semibold text-primary">{group.title}</h2>
        <Table className="table-fixed min-w-[1100px]">
          <TableHeader>
            <TableRow>
              <TableHead className="w-72">Acesso</TableHead>
              {ROLE_ORDER.map((r) => <TableHead key={r} className="text-center">{ROLE_LABELS[r]}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {group.modules.map((m) => (
              <TableRow key={m.key}>
                <TableCell>
                  <p className="font-semibold">{m.label}</p>
                  <p className="text-xs text-muted-foreground">{m.description}</p>
                </TableCell>
                {ROLE_ORDER.map((r) => {
                  const on = valueOf(r, m.key);
                  const locked = isLocked(r, m.key) || !canEditPermissionRole(roles, r);
                  return (
                    <TableCell key={r} className="text-center">
                      <div className="inline-flex items-center gap-2">
                        <Switch
                          checked={on}
                          disabled={!rules.ready || locked || saving === `${r}:${m.key}` || !rows.some((row) => row.role === r && row.module === m.key)}
                          onCheckedChange={(v) => toggle(r, m.key, v)}
                          aria-label={`${m.label} — ${ROLE_LABELS[r]}`}
                        />
                        <span className="w-7 text-xs">{on ? "Sim" : "Não"}</span>
                        {locked && <Lock className="size-3 text-muted-foreground" aria-label="Fixo" />}
                      </div>
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>)}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">O Gerente de um projeto continua podendo editar e encerrar aquele projeto, qualquer que seja seu perfil.</p>
      </TabsContent>
      </Tabs>

    </>
  );
}

