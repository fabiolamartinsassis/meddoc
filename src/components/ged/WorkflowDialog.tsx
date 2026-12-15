import { useState } from "react";
import { sendAssignmentEmail } from "@/lib/notifications/notify-client";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { friendlyError, rpc } from "@/lib/ged/data";
import type { GedDocument, GedPerson, GedVersion } from "@/lib/ged/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "./Common";

type StepDraft = { name: string; responsible_id: string; deadline: string };
export function WorkflowDialog({ document, version, people, onClose }: { document: GedDocument; version: GedVersion; people: GedPerson[]; onClose: () => void }) {
  const [steps, setSteps] = useState<StepDraft[]>([{ name: "Revisão e aprovação", responsible_id: "", deadline: "" }]);
  const [requiresSignature, setRequiresSignature] = useState(false); const [busy, setBusy] = useState(false); const qc = useQueryClient();
  const update = (index: number, patch: Partial<StepDraft>) => setSteps((all) => all.map((s, i) => i === index ? { ...s, ...patch } : s));
  async function submit() {
    if (steps.some((s) => !s.responsible_id || !s.name.trim())) { toast.error("Informe nome e responsável em todas as etapas."); return; }
    setBusy(true);
    try { await rpc("ged_start_workflow", { _input: { version_id: version.id, requires_signature: requiresSignature, steps: steps.map((s) => ({ ...s, deadline: s.deadline ? new Date(s.deadline).toISOString() : null })) } });
      sendAssignmentEmail("ged_version", version.id); await qc.invalidateQueries({ queryKey: ["ged"] }); toast.success("Fluxo iniciado e primeiro responsável notificado"); onClose();
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={(o) => !o && !busy && onClose()}><DialogContent className="max-w-3xl"><DialogHeader><DialogTitle>Novo fluxo de aprovação</DialogTitle><DialogDescription>{document.title} · versão {version.version_number}. As etapas são sequenciais e cada decisão fica registrada.</DialogDescription></DialogHeader>
    <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">{steps.map((s, i) => <div key={i} className="grid items-end gap-3 rounded-xl border p-4 sm:grid-cols-[1fr_1fr_1fr_auto]"><Field label={`Etapa ${i + 1}`} required><Input value={s.name} onChange={(e) => update(i, { name: e.target.value })} /></Field><Field label="Responsável" required><Select value={s.responsible_id} onValueChange={(v) => update(i, { responsible_id: v })}><SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{people.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name ?? p.email}</SelectItem>)}</SelectContent></Select></Field><Field label="Prazo"><Input type="datetime-local" value={s.deadline} onChange={(e) => update(i, { deadline: e.target.value })} /></Field><Button variant="ghost" size="icon" aria-label="Remover etapa" disabled={steps.length === 1} onClick={() => setSteps((all) => all.filter((_, x) => x !== i))}><Trash2 className="size-4 text-destructive" /></Button></div>)}</div>
    <Button variant="outline" onClick={() => setSteps((all) => [...all, { name: "", responsible_id: "", deadline: "" }])}><Plus className="size-4" /> Adicionar etapa</Button>
    <label className="flex items-center gap-2 text-sm"><Checkbox checked={requiresSignature} onCheckedChange={(v) => setRequiresSignature(v === true)} /> Exigir assinatura eletrônica após todas as aprovações</label>
    <DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={busy} onClick={submit}>{busy ? "Iniciando…" : "Iniciar fluxo"}</Button></DialogFooter>
  </DialogContent></Dialog>;
}
