import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArrowUpDown, Download, Plus, Search, Upload } from "lucide-react";
import { toast } from "sonner";
import { gedDb, rows, useGedAccess, useGedBase, DEFAULT_SETTINGS } from "@/lib/ged/data";
import { compareByLote, currentVersion, filterDocuments, formatBytes } from "@/lib/ged/logic";
import { downloadVersion } from "@/lib/ged/files";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfidentialityBadge, DocumentStatusBadge, EmptyState, formatDate, headMeta, ModuleNotice } from "@/components/ged/Common";

export const Route = createFileRoute("/_app/documentos/biblioteca")({ head: () => headMeta("Biblioteca de Documentos", "Busca por título, conteúdo OCR e metadados, com filtros combinados."), validateSearch: (search: Record<string, unknown>): { status?: string } => typeof search["status"] === "string" ? { status: search["status"] } : {}, component: LibraryPage });

function LibraryPage() {
  const base = useGedBase(); const access = useGedAccess(); const qc = useQueryClient(); const initial = Route.useSearch();
  const [q, setQ] = useState(""); const [category, setCategory] = useState("all"); const [status, setStatus] = useState(initial.status ?? "all");
  const [author, setAuthor] = useState("all"); const [confidentiality, setConfidentiality] = useState("all"); const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [sort, setSort] = useState("lote");
  const { data: metadata = [] } = useQuery({ queryKey: ["ged", "metadata-search"], queryFn: () => rows<{ document_id: string; value: string }>(gedDb.from("ged_document_metadata").select("document_id,value").limit(15000)) });
  const settings = { ...DEFAULT_SETTINGS, ...base.settings };
  const list = useMemo(() => {
    const enriched = base.documents.map((d) => ({ ...d,
      categoryName: base.categories.find((c) => c.id === d.category_id)?.name,
      authorName: base.people.find((p) => p.id === d.author_id)?.full_name ?? "",
      searchText: `${d.produto ?? ""} ${d.lote ?? ""} ${base.versions.filter((v) => v.document_id === d.id).map((v) => v.ocr_content ?? "").join(" ")} ${metadata.filter((m) => m.document_id === d.id).map((m) => m.value).join(" ")}`,
    }));
    const filtered = filterDocuments(enriched, { q, category, status, author, confidentiality, from, to });
    return filtered.sort((a, b) => sort === "lote" ? compareByLote(a, b) : sort === "title" ? a.title.localeCompare(b.title, "pt-BR") : sort === "review" ? (a.review_date ?? "9").localeCompare(b.review_date ?? "9") : b.updated_at.localeCompare(a.updated_at));
  }, [base.documents, base.categories, base.people, base.versions, metadata, q, category, status, author, confidentiality, from, to, sort]);
  async function archive(id: string) { const { error } = await gedDb.rpc("ged_archive_document", { _document: id }); if (error) toast.error(error.message); else { toast.success("Documento arquivado"); qc.invalidateQueries({ queryKey: ["ged"] }); } }
  async function download(id: string) { const version = currentVersion(base.versions.filter((v) => v.document_id === id)); if (!version) return; try { await downloadVersion(version, settings.watermark_enabled, settings.watermark_text); } catch (e) { toast.error(e instanceof Error ? e.message : "Falha no download"); } }
  return <div>
    <PageHeader title="Biblioteca de Documentos" subtitle="Pesquise por título, conteúdo extraído e metadados." actions={access.canCreate ? <div className="flex gap-2"><Button variant="outline" asChild><Link to="/documentos/novo"><Upload className="size-4" /> Upload em lote</Link></Button><Button asChild><Link to="/documentos/novo"><Plus className="size-4" /> Novo documento</Link></Button></div> : undefined} />
    <ModuleNotice error={base.error} />
    <Card className="mb-5 space-y-3 p-4">
      <div className="relative"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input aria-label="Buscar documentos" className="pl-9" placeholder="Buscar no título, conteúdo OCR ou metadados" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Select value={category} onValueChange={setCategory}><SelectTrigger><SelectValue placeholder="Categoria" /></SelectTrigger><SelectContent><SelectItem value="all">Todas as categorias</SelectItem>{base.categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
        <Select value={status} onValueChange={setStatus}><SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger><SelectContent><SelectItem value="all">Todos os status</SelectItem>{["rascunho","em_revisao","pendente_aprovacao","reprovado","aguardando_assinatura","publicado","vencido","arquivado","descartado"].map((s) => <SelectItem key={s} value={s}>{({ rascunho:"Rascunho",em_revisao:"Em revisão",pendente_aprovacao:"Pendente",reprovado:"Reprovado",aguardando_assinatura:"Aguardando assinatura",publicado:"Publicado",vencido:"Vencido",arquivado:"Arquivado",descartado:"Descartado" } as Record<string,string>)[s]}</SelectItem>)}</SelectContent></Select>
        <Select value={author} onValueChange={setAuthor}><SelectTrigger><SelectValue placeholder="Autor" /></SelectTrigger><SelectContent><SelectItem value="all">Todos os autores</SelectItem>{base.people.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name ?? p.email}</SelectItem>)}</SelectContent></Select>
        <Select value={confidentiality} onValueChange={setConfidentiality}><SelectTrigger><SelectValue placeholder="Confidencialidade" /></SelectTrigger><SelectContent><SelectItem value="all">Toda confidencialidade</SelectItem><SelectItem value="publico">Público interno</SelectItem><SelectItem value="interno">Interno</SelectItem><SelectItem value="confidencial">Confidencial</SelectItem><SelectItem value="restrito">Restrito</SelectItem></SelectContent></Select>
        <Input type="date" aria-label="Cadastrado a partir de" value={from} onChange={(e) => setFrom(e.target.value)} /><Input type="date" aria-label="Cadastrado até" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
    </Card>
    <div className="mb-3 flex items-center justify-between text-sm text-muted-foreground"><span>{list.length} documento(s)</span><Button variant="ghost" size="sm" onClick={() => setSort(sort === "lote" ? "recent" : sort === "recent" ? "title" : sort === "title" ? "review" : "lote")}><ArrowUpDown className="size-4" /> Ordenar: {sort === "lote" ? "lote" : sort === "recent" ? "recentes" : sort === "title" ? "título" : "revisão"}</Button></div>
    {!base.loading && list.length === 0 ? <EmptyState title={base.documents.length ? "Nenhum documento encontrado" : "Nenhum documento no acervo"} text={base.documents.length ? "Ajuste os filtros ou o termo pesquisado." : "Cadastre o primeiro documento para iniciar a biblioteca."} /> : <Card className="overflow-x-auto"><table className="w-full min-w-[1100px] text-sm"><thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="p-3">Documento</th><th className="p-3">Produto</th><th className="p-3">Lote</th><th className="p-3">Categoria</th><th className="p-3">Autor</th><th className="p-3">Versão</th><th className="p-3">Status</th><th className="p-3">Confidencialidade</th><th className="p-3">Revisão</th><th className="p-3 text-right">Ações</th></tr></thead><tbody className="divide-y">{list.map((d) => { const v = currentVersion(base.versions.filter((x) => x.document_id === d.id)); return <tr key={d.id} className="hover:bg-muted/30"><td className="p-3"><Link to="/documentos/$id" params={{ id: d.id }} className="font-semibold text-primary hover:underline">{d.title}</Link><p className="mt-1 text-xs text-muted-foreground">{v?.file_name} · {formatBytes(v?.size_bytes)}</p></td><td className="p-3">{d.produto || "—"}</td><td className="p-3">{d.lote || "—"}</td><td className="p-3">{base.categories.find((c) => c.id === d.category_id)?.name}</td><td className="p-3">{base.people.find((p) => p.id === d.author_id)?.full_name ?? "—"}</td><td className="p-3">{v ? `v${v.version_number}` : "—"}</td><td className="p-3"><DocumentStatusBadge doc={d} /></td><td className="p-3"><ConfidentialityBadge value={d.confidentiality} /></td><td className="p-3">{formatDate(d.review_date)}</td><td className="p-3"><div className="flex justify-end gap-1"><Button size="sm" variant="ghost" title="Baixar" onClick={() => download(d.id)}><Download className="size-4" /></Button>{access.canCreate && d.status !== "descartado" && d.status !== "arquivado" && <Button size="sm" variant="ghost" title="Arquivar" onClick={() => archive(d.id)}><Archive className="size-4" /></Button>}</div></td></tr>; })}</tbody></table></Card>}
  </div>;
}
