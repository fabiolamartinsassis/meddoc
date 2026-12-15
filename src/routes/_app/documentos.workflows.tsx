import { createFileRoute, Link } from "@tanstack/react-router";
import { sendAssignmentEmail } from "@/lib/notifications/notify-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Check, ClipboardCheck, UserRoundCog, X } from "lucide-react";
import { toast } from "sonner";
import { gedDb, rows, rpc, friendlyError, useGedAccess, useGedBase } from "@/lib/ged/data";
import type { GedWorkflow, GedWorkflowStep } from "@/lib/ged/types";
import { useAuth } from "@/hooks/use-auth";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, formatDateTime, headMeta, ModuleNotice, VersionBadge } from "@/components/ged/Common";

export const Route = createFileRoute("/_app/documentos/workflows")({ head: () => headMeta("Aprovações de Documentos", "Fila de revisão, aprovação, devolução e comentários."), component: WorkflowsPage });
type PendingStep = GedWorkflowStep & { workflow: GedWorkflow };
function WorkflowsPage() {
  const base = useGedBase(); const access = useGedAccess(); const { user } = useAuth(); const qc = useQueryClient();
  const [scope, setScope] = useState("mine"); const [status, setStatus] = useState("pendente"); const [selected, setSelected] = useState<PendingStep | null>(null); const [reassign, setReassign] = useState<PendingStep | null>(null);
  const { data: steps = [], isLoading, error } = useQuery({ queryKey: ["ged", "workflow-queue"], queryFn: async () => {
    const allSteps = await rows<GedWorkflowStep>(gedDb.from("ged_workflow_steps").select("*").order("created_at", { ascending: false }).limit(1000));
    const workflows = await rows<GedWorkflow>(gedDb.from("ged_workflows").select("*").order("created_at", { ascending: false }).limit(1000));
    return allSteps.map((s) => ({ ...s, workflow: workflows.find((w) => w.id === s.workflow_id) })).filter((s): s is PendingStep => !!s.workflow);
  } });
  const list = useMemo(() => steps.filter((s) => (scope === "all" || s.responsible_id === user?.id) && (status === "all" || s.status === status)), [steps, scope, status, user?.id]);
  const name = (id: string) => base.people.find((p) => p.id === id)?.full_name ?? "Usuário";
  return <div><PageHeader title="Aprovações e revisões" subtitle="Analise a versão, registre seu parecer e encaminhe a próxima etapa." /><ModuleNotice error={error ?? base.error} />
    <div className="mb-5 flex flex-wrap gap-3"><Select value={scope} onValueChange={setScope}><SelectTrigger className="w-64"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="mine">Minhas pendências</SelectItem>{access.canAdmin && <SelectItem value="all">Todas as etapas autorizadas</SelectItem>}</SelectContent></Select><Select value={status} onValueChange={setStatus}><SelectTrigger className="w-52"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pendente">Pendentes</SelectItem><SelectItem value="aprovado">Aprovadas</SelectItem><SelectItem value="reprovado">Devolvidas</SelectItem><SelectItem value="all">Todas</SelectItem></SelectContent></Select></div>
    {isLoading ? <p className="text-muted-foreground">Carregando fila…</p> : list.length === 0 ? <EmptyState icon={<ClipboardCheck className="size-7" />} title="Nenhuma etapa nesta fila" text="Quando um fluxo for iniciado, o responsável encontrará aqui a etapa para análise." /> : <div className="space-y-3">{list.map((s) => { const doc = base.documents.find((d) => d.id === s.workflow.document_id); return <Card key={s.id} className="p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><Link to="/documentos/$id" params={{ id: s.workflow.document_id }} className="font-semibold text-primary hover:underline">{doc?.title ?? "Documento"}</Link><p className="mt-1 text-sm">Etapa {s.step_order}: {s.name}</p><p className="mt-1 text-xs text-muted-foreground">Responsável: {name(s.responsible_id)} · Prazo: {formatDateTime(s.deadline)}</p>{s.comments && <p className="mt-2 text-sm">Parecer: {s.comments}</p>}</div><div className="flex items-center gap-2"><VersionBadge status={s.status} />{access.canAdmin && s.status === "pendente" && <Button size="sm" variant="outline" onClick={() => setReassign(s)}><UserRoundCog className="size-4" /> Reatribuir</Button>}{s.status === "pendente" && s.responsible_id === user?.id && <Button size="sm" onClick={() => setSelected(s)}>Analisar</Button>}</div></div></Card>; })}</div>}
    {selected && <DecisionDialog step={selected} onClose={() => setSelected(null)} />}{reassign && <ReassignDialog step={reassign} people={base.people} onClose={() => setReassign(null)} onSaved={() => qc.invalidateQueries({ queryKey: ["ged"] })} />}
  </div>;
}
function DecisionDialog({ step, onClose }: { step: PendingStep; onClose: () => void }) {
  const [comments, setComments] = useState(""); const [busy, setBusy] = useState(false); const qc = useQueryClient();
  async function decide(decision: "aprovar" | "reprovar") { if (decision === "reprovar" && !comments.trim()) { toast.error("Informe o motivo da devolução."); return; } setBusy(true);
    try { await rpc("ged_decide_step", { _step: step.id, _decision: decision, _comments: comments }); if (decision === "aprovar") sendAssignmentEmail("ged_version", step.workflow.version_id); await qc.invalidateQueries({ queryKey: ["ged"] }); toast.success(decision === "aprovar" ? "Etapa aprovada" : "Versão devolvida para revisão"); onClose(); }
    catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); } }
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>{step.name}</DialogTitle><DialogDescription>Abra o documento para conferir a versão antes de decidir. A decisão e o comentário serão registrados na auditoria.</DialogDescription></DialogHeader><Button variant="outline" asChild><Link to="/documentos/$id" params={{ id: step.workflow.document_id }}>Abrir documento e visualizar versão</Link></Button><Field label="Parecer / comentários" required={false}><Textarea rows={5} value={comments} onChange={(e) => setComments(e.target.value)} placeholder="Opcional para aprovar; obrigatório para devolver." /></Field><DialogFooter className="sm:justify-between"><Button variant="destructive" disabled={busy} onClick={() => decide("reprovar")}><X className="size-4" /> Devolver para revisão</Button><Button disabled={busy} onClick={() => decide("aprovar")}><Check className="size-4" /> Aprovar etapa</Button></DialogFooter></DialogContent></Dialog>;
}
function ReassignDialog({ step, people, onClose, onSaved }: { step: PendingStep; people: { id: string; full_name: string | null; email: string }[]; onClose: () => void; onSaved: () => void }) {
  const [person, setPerson] = useState(step.responsible_id); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false);
  async function save() { setBusy(true); try { await rpc("ged_reassign_step", { _step: step.id, _responsible: person, _reason: reason }); sendAssignmentEmail("ged_version", step.workflow.version_id); onSaved(); toast.success("Etapa reatribuída"); onClose(); } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); } }
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>Reatribuir etapa</DialogTitle><DialogDescription>O novo responsável será notificado e o motivo ficará na auditoria.</DialogDescription></DialogHeader><Field label="Novo responsável" required><Select value={person} onValueChange={setPerson}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{people.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name ?? p.email}</SelectItem>)}</SelectContent></Select></Field><Field label="Motivo" required><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field><DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={busy} onClick={save}>Reatribuir</Button></DialogFooter></DialogContent></Dialog>;
}
