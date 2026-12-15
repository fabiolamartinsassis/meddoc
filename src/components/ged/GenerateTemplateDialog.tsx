import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { friendlyError, rpc, useGedBase } from "@/lib/ged/data";
import { renderTemplate, safeFileName } from "@/lib/ged/logic";
import { cancelIncomplete, finalizeUploadedFile } from "@/lib/ged/upload";
import type { GedTemplate } from "@/lib/ged/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "./Common";

export function GenerateTemplateDialog({ template, onClose }: { template: GedTemplate; onClose: () => void }) {
  const base = useGedBase(); const qc = useQueryClient(); const fields = useMemo(() => Array.from(new Set(Array.from(template.content.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)).map((m) => m[1]!))), [template.content]);
  const [values, setValues] = useState<Record<string, string>>({}); const [category, setCategory] = useState(""); const [title, setTitle] = useState(""); const [busy, setBusy] = useState(false);
  async function generate() { if (!category || !title.trim()) { toast.error("Informe título e categoria."); return; } setBusy(true); const versionId = crypto.randomUUID();
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${title.replace(/[<>]/g, "")}</title><style>body{font-family:Arial,sans-serif;max-width:800px;margin:48px auto;line-height:1.6;color:#26364D}h1,h2{color:#26364D}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px}</style></head><body>${renderTemplate(template.content, values).rendered}</body></html>`;
    const file = new File([html], `${safeFileName(title)}.html`, { type: "text/html" }); const path = `ged/${versionId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    try { const docId = await rpc<string>("ged_create_document", { _input: { version_id: versionId, category_id: category, title: title.trim(), confidentiality: "interno", review_date: null, template_id: template.id, file_path: path, file_name: file.name, mime_type: file.type, size_bytes: file.size, metadata: {}, notify_reviewers: false } });
      try { await finalizeUploadedFile(versionId, file, path); } catch (e) { await cancelIncomplete(versionId, path); throw e; }
      await qc.invalidateQueries({ queryKey: ["ged"] }); toast.success("Documento gerado com os campos preenchidos"); onClose(); window.location.assign(`/documentos/${docId}`);
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); } }
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>Gerar a partir de {template.name}</DialogTitle><DialogDescription>Preencha os campos para criar um novo documento na versão 1.</DialogDescription></DialogHeader><div className="max-h-[60vh] space-y-4 overflow-y-auto"><div className="grid gap-4 sm:grid-cols-2"><Field label="Título" required><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field><Field label="Categoria" required><Select value={category} onValueChange={setCategory}><SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{base.categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></Field></div>{fields.map((f) => <Field key={f} label={f.replaceAll("_", " ")}><Input value={values[f] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))} /></Field>)}{fields.length === 0 && <p className="text-sm text-muted-foreground">Este modelo não possui campos dinâmicos.</p>}</div><DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={busy} onClick={generate}>{busy ? "Gerando…" : "Gerar documento"}</Button></DialogFooter></DialogContent></Dialog>;
}
