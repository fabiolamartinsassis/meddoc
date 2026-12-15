import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { friendlyError, rpc, useGedBase, DEFAULT_SETTINGS } from "@/lib/ged/data";
import { safeFileName, validateFile } from "@/lib/ged/logic";
import { cancelIncomplete, finalizeUploadedFile, runOcr } from "@/lib/ged/upload";
import type { GedDocument } from "@/lib/ged/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "./Common";

export function RevisionDialog({ document, onClose }: { document: GedDocument; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false); const [progress, setProgress] = useState("");
  const qc = useQueryClient(); const { settings: stored } = useGedBase(); const settings = { ...DEFAULT_SETTINGS, ...stored };
  async function submit() {
    if (!file || !reason.trim()) { toast.error("Selecione o arquivo e informe a justificativa."); return; }
    const invalid = validateFile(file, settings.max_upload_mb, settings.allowed_extensions); if (invalid) { toast.error(invalid); return; }
    setBusy(true); const versionId = crypto.randomUUID(); const path = `ged/${versionId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    try {
      await rpc("ged_create_version", { _input: { document_id: document.id, version_id: versionId, file_path: path, file_name: file.name, mime_type: file.type || null, size_bytes: file.size, reason: reason.trim() } });
      try { await finalizeUploadedFile(versionId, file, path); } catch (error) { await cancelIncomplete(versionId, path); throw error; }
      if (settings.ocr_enabled) { try { await runOcr(versionId, file, (p, label) => setProgress(`${label} (${p}%)`)); } catch { toast.error("A revisão foi salva, mas o OCR falhou. Você pode reprocessá-la."); } }
      await qc.invalidateQueries({ queryKey: ["ged"] }); toast.success("Nova revisão criada. A versão anterior foi preservada."); onClose();
    } catch (error) { toast.error(friendlyError(error)); } finally { setBusy(false); }
  }
  return <Dialog open onOpenChange={(open) => !open && !busy && onClose()}><DialogContent><DialogHeader><DialogTitle>Nova revisão</DialogTitle><DialogDescription>Uma nova versão será criada sem sobrescrever nenhum arquivo.</DialogDescription></DialogHeader>
    <Field label="Novo arquivo" required><Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
    <Field label="Justificativa da alteração" required><Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={4} /></Field>
    {progress && <p className="text-sm text-muted-foreground">{progress}</p>}
    <DialogFooter><Button variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button disabled={busy} onClick={submit}>{busy ? "Processando…" : "Criar revisão"}</Button></DialogFooter>
  </DialogContent></Dialog>;
}
