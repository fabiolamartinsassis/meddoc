import { useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { FileUp, Loader2, UploadCloud } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { gedDb, friendlyError, rpc, useGedAccess, useGedBase, DEFAULT_SETTINGS } from "@/lib/ged/data";
import { safeFileName, validateFile, validateMetadata } from "@/lib/ged/logic";
import { cancelIncomplete, finalizeUploadedFile, runOcr } from "@/lib/ged/upload";
import { extractDocumentText } from "@/lib/ged/ocr";
import { extractProductFields, type ProductFields } from "@/lib/ged/ai.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, Field, InfoNote, ModuleNotice } from "./Common";

/** PDFs and photos also go to the AI as the file itself, so it can read tables and scanned pages. */
async function fileForAi(file: File) {
  const type = file.type || (/\.pdf$/i.test(file.name) ? "application/pdf" : "");
  if (!/^(application\/pdf|image\/(png|jpe?g|webp))$/.test(type) || file.size > 7_000_000) return null;
  const bytes = new Uint8Array(await file.arrayBuffer()); let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { name: file.name, type, base64: btoa(binary) };
}

export function DocumentForm() {
  const base = useGedBase(); const access = useGedAccess(); const qc = useQueryClient(); const navigate = useNavigate();
  const settings = { ...DEFAULT_SETTINGS, ...base.settings };
  const [categoryId, setCategoryId] = useState(""); const [title, setTitle] = useState("");
  const [confidentiality, setConfidentiality] = useState("interno"); const [reviewDate, setReviewDate] = useState("");
  const [files, setFiles] = useState<File[]>([]); const [metadata, setMetadata] = useState<Record<string, unknown>>({});
  const [products, setProducts] = useState<ProductFields[]>([]); const [extracting, setExtracting] = useState<number[]>([]);
  const extractWithAi = useServerFn(extractProductFields); const extractionRun = useRef(0);
  const [notify, setNotify] = useState(false); const [busy, setBusy] = useState(false); const [progress, setProgress] = useState("");
  const attributes = useMemo(() => base.attributes.filter((a) => a.category_id === categoryId), [base.attributes, categoryId]);
  const category = base.categories.find((c) => c.id === categoryId);
  const batch = files.length > 1;

  function chooseFiles(list: FileList | null) {
    const selected = Array.from(list ?? []);
    for (const file of selected) { const error = validateFile(file, settings.max_upload_mb, settings.allowed_extensions); if (error) { toast.error(`${file.name}: ${error}`); return; } }
    setFiles(selected); if (selected.length === 1 && !title) setTitle(selected[0]!.name.replace(/\.[^.]+$/, ""));
    setProducts(selected.map(() => ({ produto: "", lote: "", validade: "" }))); void extractAll(selected);
  }
  function changeCategory(id: string) { setCategoryId(id); setMetadata({}); }

  function setProduct(index: number, key: keyof ProductFields, value: string) {
    setProducts((list) => list.map((p, i) => (i === index ? { ...p, [key]: value } : p)));
  }

  /** Runs automatically after the files are chosen; one file at a time, and a new selection cancels the old run. */
  async function extractAll(selected: File[]) {
    const run = ++extractionRun.current;
    setExtracting(selected.map((_, i) => i));
    let missing = 0; const reasons: string[] = []; const gaps: string[] = [];
    for (let index = 0; index < selected.length; index++) {
      if (run !== extractionRun.current) return;
      const file = selected[index]!;
      try {
        const text = await extractDocumentText(file).then((r) => r.text, () => "");
        const result = await extractWithAi({ data: { text, file: await fileForAi(file) } });
        if (run !== extractionRun.current) return;
        if (result.ok) setProducts((list) => list.map((p, i) => (i === index ? { produto: p.produto || result.fields.produto, lote: p.lote || result.fields.lote, validade: p.validade || result.fields.validade } : p)));
        if (!result.ok) reasons.push(`${file.name}: ${result.message}`);
        if (result.ok) { const empty = [!result.fields.produto && "Produto", !result.fields.lote && "Lote", !result.fields.validade && "Validade"].filter(Boolean); if (empty.length) { missing++; gaps.push(`${file.name}: ${empty.join(", ")}`); } }
        else missing++;
      } catch (error) { missing++; reasons.push(`${file.name}: ${friendlyError(error)}`); }
      if (run === extractionRun.current) setExtracting((list) => list.filter((i) => i !== index));
    }
    if (run !== extractionRun.current) return;
    if (reasons.length) toast.error(`A IA não conseguiu ler ${reasons.length} arquivo(s). ${reasons[0]}`, { duration: 10000 });
    else if (missing) toast.error(`A IA não encontrou no documento: ${gaps[0]}${missing > 1 ? ` (e mais ${missing - 1} arquivo(s))` : ""}. Preencha manualmente.`, { duration: 10000 });
    else toast.success("Produto, Lote e Validade preenchidos pela IA. Confira antes de salvar.");
  }

  async function submit() {
    if (!files.length || !categoryId || (!batch && !title.trim())) { toast.error("Selecione a categoria, o arquivo e informe o título."); return; }
    const errors = validateMetadata(attributes, metadata); if (errors.length) { toast.error(errors[0]); return; }
    if (extracting.length) { toast.error("Aguarde a IA terminar de ler os arquivos."); return; }
    const incomplete = files.findIndex((_, i) => !products[i]?.produto.trim() || !products[i]?.lote.trim() || !products[i]?.validade);
    if (incomplete >= 0) { toast.error(`${files[incomplete]!.name}: Produto, Lote e Validade são obrigatórios.`); return; }
    setBusy(true);
    let firstId: string | null = null;
    try {
      for (let index = 0; index < files.length; index++) {
        const file = files[index]!; const versionId = crypto.randomUUID();
        const path = `ged/${versionId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
        setProgress(`Cadastrando ${index + 1} de ${files.length}: ${file.name}`);
        const documentId = await rpc<string>("ged_create_document", { _input: {
          version_id: versionId, category_id: categoryId, title: batch ? file.name.replace(/\.[^.]+$/, "") : title.trim(),
          confidentiality, review_date: reviewDate || null, template_id: category?.template_id ?? null,
          file_path: path, file_name: file.name, mime_type: file.type || null, size_bytes: file.size, metadata, notify_reviewers: notify,
          produto: products[index]!.produto.trim(), lote: products[index]!.lote.trim(), validade: products[index]!.validade,
        } });
        firstId ??= documentId;
        try { await finalizeUploadedFile(versionId, file, path); }
        catch (error) { await cancelIncomplete(versionId, path); throw error; }
        if (settings.ocr_enabled) {
          try { await runOcr(versionId, file, (percent, label) => setProgress(`${file.name}: ${label} (${percent}%)`)); }
          catch (error) { toast.error(`Documento salvo, mas o OCR falhou: ${friendlyError(error)}`); }
        }
      }
      await qc.invalidateQueries({ queryKey: ["ged"] });
      toast.success(files.length === 1 ? "Documento cadastrado com sucesso" : `${files.length} documentos cadastrados`);
      if (files.length === 1 && firstId) navigate({ to: "/documentos/$id", params: { id: firstId } }); else navigate({ to: "/documentos/biblioteca" });
    } catch (error) { toast.error(friendlyError(error)); }
    finally { setBusy(false); setProgress(""); }
  }

  if (!access.canCreate) return <p className="text-muted-foreground">Seu perfil permite consultar documentos, mas não cadastrar novos.</p>;
  return <div className="max-w-4xl space-y-6">
    <ModuleNotice error={base.error} />
    {base.categories.length === 0 && !base.loading ? <EmptyState title="Cadastre uma categoria primeiro" text="A categoria define os metadados, o modelo e os prazos do documento." action={access.canAdmin ? <Button onClick={() => navigate({ to: "/documentos/categorias" })}>Criar primeira categoria</Button> : undefined} /> : (
      <Card className="p-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Categoria" required><Select value={categoryId} onValueChange={changeCategory}><SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{base.categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></Field>
          <Field label="Confidencialidade" required><Select value={confidentiality} onValueChange={setConfidentiality}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="publico">Público interno</SelectItem><SelectItem value="interno">Interno</SelectItem><SelectItem value="confidencial">Confidencial</SelectItem><SelectItem value="restrito">Restrito</SelectItem></SelectContent></Select></Field>
          {!batch && <Field label="Título" required><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={250} /></Field>}
          <Field label="Próxima revisão" hint="Se não informada, usa o intervalo da categoria."><Input type="date" value={reviewDate} onChange={(e) => setReviewDate(e.target.value)} /></Field>
        </div>
        {attributes.length > 0 && <div className="mt-6 border-t pt-5"><h2 className="mb-4 font-semibold">Metadados da categoria</h2><div className="grid gap-5 sm:grid-cols-2">{attributes.map((a) => <Field key={a.id} label={a.name} required={a.required} {...(a.validation_rule ? { hint: `Formato: ${a.validation_rule}` } : {})}>
          {a.type === "lista" ? <Select value={String(metadata[a.id] ?? "")} onValueChange={(v) => setMetadata((m) => ({ ...m, [a.id]: v }))}><SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent>{a.options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent></Select>
            : a.type === "booleano" ? <Select value={String(metadata[a.id] ?? "")} onValueChange={(v) => setMetadata((m) => ({ ...m, [a.id]: v }))}><SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger><SelectContent><SelectItem value="true">Sim</SelectItem><SelectItem value="false">Não</SelectItem></SelectContent></Select>
            : <Input type={a.type === "data" ? "date" : a.type === "numero" ? "number" : "text"} step={a.type === "numero" ? "any" : undefined} value={String(metadata[a.id] ?? "")} onChange={(e) => setMetadata((m) => ({ ...m, [a.id]: e.target.value }))} />}
        </Field>)}</div></div>}
        <div className="mt-6 border-t pt-5"><Field label="Arquivos" required hint={`PDF, Office, texto ou imagens. Até ${settings.max_upload_mb} MB por arquivo. OCR local para PDF, TXT, PNG e JPG.`}>
          <label className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed bg-muted/30 p-6 text-center hover:bg-muted/60"><UploadCloud className="mb-2 size-8 text-primary" /><span className="font-medium">Clique para selecionar um ou vários arquivos</span><span className="mt-1 text-xs text-muted-foreground">Cada arquivo terá sua própria versão 1 e identificador.</span><input type="file" multiple className="hidden" onChange={(e) => chooseFiles(e.target.files)} /></label>
        </Field>
        {files.length > 0 && <ul className="mt-3 divide-y rounded-lg border">{files.map((f, i) => <li key={`${f.name}-${i}`} className="flex items-center gap-2 p-3 text-sm"><FileUp className="size-4 text-primary" /><span className="min-w-0 flex-1 truncate">{f.name}</span><span className="text-xs text-muted-foreground">{(f.size / 1024 / 1024).toFixed(2)} MB</span></li>)}</ul>}</div>
        {files.length > 0 && <div className="mt-6 border-t pt-5">
          <h2 className="mb-1 font-semibold">Dados do produto</h2>
          <p className="mb-4 text-xs text-muted-foreground">A IA lê cada arquivo automaticamente e preenche os campos. Confira antes de salvar; todos são obrigatórios.</p>
          <div className="space-y-4">{files.map((f, i) => <div key={`${f.name}-${i}`} className={batch ? "rounded-lg border p-3" : undefined}>
            {batch && <p className="mb-3 truncate text-sm font-medium">{f.name}</p>}
            {extracting.includes(i) && <p role="status" className="mb-3 flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin" /> IA lendo o documento…</p>}
            <div className="grid gap-5 sm:grid-cols-3">
              <Field label="Produto" required><Input value={products[i]?.produto ?? ""} onChange={(e) => setProduct(i, "produto", e.target.value)} maxLength={250} /></Field>
              <Field label="Lote" required><Input value={products[i]?.lote ?? ""} onChange={(e) => setProduct(i, "lote", e.target.value)} maxLength={250} /></Field>
              <Field label="Validade" required><Input type="date" value={products[i]?.validade ?? ""} onChange={(e) => setProduct(i, "validade", e.target.value)} /></Field>
            </div>
          </div>)}</div>
        </div>}
        <label className="mt-5 flex items-center gap-2 text-sm"><Checkbox checked={notify} onCheckedChange={(v) => setNotify(v === true)} /> Notificar revisores com permissão na categoria</label>
        <InfoNote>O arquivo original será preservado. A publicação exige um fluxo de aprovação; versões pendentes recebem marca d’água na visualização e no download.</InfoNote>
        <div className="mt-6 flex flex-wrap items-center gap-3"><Button disabled={busy || extracting.length > 0} onClick={submit}>{busy && <Loader2 className="size-4 animate-spin" />} {busy ? "Processando…" : batch ? `Cadastrar ${files.length} documentos` : "Salvar documento"}</Button><Button variant="outline" disabled={busy} onClick={() => history.back()}>Cancelar</Button></div>
        {progress && <p role="status" className="mt-3 text-sm text-muted-foreground">{progress}</p>}
      </Card>
    )}
  </div>;
}
