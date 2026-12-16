import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { FileUp, Loader2, Sparkles, UploadCloud } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { gedDb, friendlyError, rpc, useGedAccess, useGedBase, DEFAULT_SETTINGS } from "@/lib/ged/data";
import { safeFileName, validateFile, validateMetadata } from "@/lib/ged/logic";
import { cancelIncomplete, finalizeUploadedFile, runOcr } from "@/lib/ged/upload";
import { extractDocumentText } from "@/lib/ged/ocr";
import { extractProductFields } from "@/lib/ged/ai.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, Field, InfoNote, ModuleNotice } from "./Common";

export function DocumentForm() {
  const base = useGedBase(); const access = useGedAccess(); const qc = useQueryClient(); const navigate = useNavigate();
  const settings = { ...DEFAULT_SETTINGS, ...base.settings };
  const [categoryId, setCategoryId] = useState(""); const [title, setTitle] = useState("");
  const [confidentiality, setConfidentiality] = useState("interno"); const [reviewDate, setReviewDate] = useState("");
  const [files, setFiles] = useState<File[]>([]); const [metadata, setMetadata] = useState<Record<string, unknown>>({});
  const [produto, setProduto] = useState(""); const [lote, setLote] = useState(""); const [validade, setValidade] = useState(""); const [aiBusy, setAiBusy] = useState(false);
  const extractWithAi = useServerFn(extractProductFields);
  const [notify, setNotify] = useState(false); const [busy, setBusy] = useState(false); const [progress, setProgress] = useState("");
  const attributes = useMemo(() => base.attributes.filter((a) => a.category_id === categoryId), [base.attributes, categoryId]);
  const category = base.categories.find((c) => c.id === categoryId);
  const batch = files.length > 1;

  function chooseFiles(list: FileList | null) {
    const selected = Array.from(list ?? []);
    for (const file of selected) { const error = validateFile(file, settings.max_upload_mb, settings.allowed_extensions); if (error) { toast.error(`${file.name}: ${error}`); return; } }
    setFiles(selected); if (selected.length === 1 && !title) setTitle(selected[0]!.name.replace(/\.[^.]+$/, ""));
  }
  function changeCategory(id: string) { setCategoryId(id); setMetadata({}); }

  async function fillWithAi() {
    const file = files[0]; if (!file || batch) { toast.error("Selecione um arquivo para a IA analisar."); return; }
    setAiBusy(true);
    try {
      const { text } = await extractDocumentText(file, (percent, label) => setProgress(`IA: ${label} (${percent}%)`));
      setProgress("IA: identificando produto, lote e validade…");
      const result = await extractWithAi({ data: { text } });
      if (!result.ok) { toast.error(result.message); return; }
      const { fields } = result;
      if (fields.produto) setProduto(fields.produto); if (fields.lote) setLote(fields.lote); if (fields.validade) setValidade(fields.validade);
      if (fields.produto || fields.lote || fields.validade) toast.success("Campos preenchidos pela IA. Confira antes de salvar.");
      else toast.error("A IA não encontrou produto, lote ou validade neste documento.");
    } catch (error) { toast.error(friendlyError(error)); }
    finally { setAiBusy(false); setProgress(""); }
  }

  async function submit() {
    if (!files.length || !categoryId || (!batch && !title.trim())) { toast.error("Selecione a categoria, o arquivo e informe o título."); return; }
    const errors = validateMetadata(attributes, metadata); if (errors.length) { toast.error(errors[0]); return; }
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
          ...(batch ? {} : { produto: produto.trim() || null, lote: lote.trim() || null, validade: validade || null }),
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
        {!batch && <div className="mt-6 border-t pt-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Dados do produto</h2><Button type="button" variant="outline" size="sm" disabled={busy || aiBusy || files.length !== 1} onClick={fillWithAi} title={files.length !== 1 ? "Selecione o arquivo primeiro" : undefined}>{aiBusy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {aiBusy ? "Analisando…" : "Extrair com IA"}</Button></div>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field label="Produto"><Input value={produto} onChange={(e) => setProduto(e.target.value)} maxLength={250} /></Field>
            <Field label="Lote"><Input value={lote} onChange={(e) => setLote(e.target.value)} maxLength={250} /></Field>
            <Field label="Validade"><Input type="date" value={validade} onChange={(e) => setValidade(e.target.value)} /></Field>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">A IA lê o texto do arquivo selecionado e sugere os valores. Confira antes de salvar.</p>
        </div>}
        <label className="mt-5 flex items-center gap-2 text-sm"><Checkbox checked={notify} onCheckedChange={(v) => setNotify(v === true)} /> Notificar revisores com permissão na categoria</label>
        <InfoNote>O arquivo original será preservado. A publicação exige um fluxo de aprovação; versões pendentes recebem marca d’água na visualização e no download.</InfoNote>
        <div className="mt-6 flex flex-wrap items-center gap-3"><Button disabled={busy} onClick={submit}>{busy && <Loader2 className="size-4 animate-spin" />} {busy ? "Processando…" : batch ? `Cadastrar ${files.length} documentos` : "Salvar documento"}</Button><Button variant="outline" disabled={busy} onClick={() => history.back()}>Cancelar</Button></div>
        {progress && <p role="status" className="mt-3 text-sm text-muted-foreground">{progress}</p>}
      </Card>
    )}
  </div>;
}
