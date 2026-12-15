import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { friendlyError, rpc } from "@/lib/ged/data";
import type { GedPerson, GedVersion } from "@/lib/ged/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InfoNote } from "./Common";

export function SignatureRequestDialog({ version, people, onClose }: { version: GedVersion; people: GedPerson[]; onClose: () => void }) {
  const [selected, setSelected] = useState<string[]>([]); const [busy, setBusy] = useState(false); const qc = useQueryClient();
  async function submit() { if (!selected.length) { toast.error("Selecione ao menos um signatário."); return; } setBusy(true);
    try { await rpc("ged_request_signatures", { _version: version.id, _signers: selected }); await qc.invalidateQueries({ queryKey: ["ged"] }); toast.success("Solicitações de assinatura enviadas"); onClose(); }
    catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); } }
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>Solicitar assinaturas</DialogTitle><DialogDescription>Versão {version.version_number}. Cada signatário deverá entrar com sua conta corporativa e confirmar sua identidade.</DialogDescription></DialogHeader>
    <div className="max-h-72 space-y-2 overflow-y-auto">{people.map((p) => <label key={p.id} className="flex items-center gap-3 rounded-lg border p-3 text-sm"><Checkbox checked={selected.includes(p.id)} onCheckedChange={(v) => setSelected((all) => v === true ? [...all, p.id] : all.filter((id) => id !== p.id))} /><span>{p.full_name ?? p.email}<span className="block text-xs text-muted-foreground">{p.email}</span></span></label>)}</div>
    <InfoNote>A assinatura interna registra identidade, versão, hash do arquivo, declaração e horário. Ela não equivale a um certificado ICP-Brasil; o provedor pode ser configurado conforme a política da empresa.</InfoNote>
    <DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={busy} onClick={submit}>Enviar solicitações</Button></DialogFooter>
  </DialogContent></Dialog>;
}
