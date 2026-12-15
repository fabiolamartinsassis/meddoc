import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, CheckCircle2, Clock3, FileText } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { gedDb, rows, useGedAccess, useGedBase, DEFAULT_SETTINGS } from "@/lib/ged/data";
import { documentKpis, effectiveStatus, isReviewDue, STATUS_LABELS } from "@/lib/ged/logic";
import type { GedWorkflow, GedWorkflowStep } from "@/lib/ged/types";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DocumentStatusBadge, EmptyState, formatDate, headMeta, ModuleNotice, NewDocumentButton } from "@/components/ged/Common";

export const Route = createFileRoute("/_app/documentos/")({ head: () => headMeta("Painel de Documentos", "Indicadores, pendências, revisões e alertas do acervo documental."), component: DocumentDashboard });

function DocumentDashboard() {
  const base = useGedBase(); const access = useGedAccess(); const settings = { ...DEFAULT_SETTINGS, ...base.settings };
  const { data: pending = [] } = useQuery({ queryKey: ["ged", "pending-dashboard"], queryFn: async () => {
    const steps = await rows<GedWorkflowStep>(gedDb.from("ged_workflow_steps").select("*").eq("status", "pendente").order("deadline").limit(100));
    const workflows = await rows<GedWorkflow>(gedDb.from("ged_workflows").select("*").eq("status", "em_andamento").limit(500));
    return steps.map((s) => ({ ...s, workflow: workflows.find((w) => w.id === s.workflow_id) })).filter((s) => s.workflow);
  } });
  const k = documentKpis(base.documents, settings.review_alert_days);
  const byCategory = base.categories.map((c) => ({ name: c.name, value: base.documents.filter((d) => d.category_id === c.id).length })).filter((c) => c.value > 0);
  const statusData = (["publicado", "pendente_aprovacao", "em_revisao", "vencido", "arquivado"] as const).map((s) => ({ name: STATUS_LABELS[s], value: base.documents.filter((d) => effectiveStatus(d) === s).length })).filter((s) => s.value > 0);
  const alerts = base.documents.filter((d) => effectiveStatus(d) === "vencido" || isReviewDue(d, settings.review_alert_days)).sort((a, b) => (a.review_date ?? "9").localeCompare(b.review_date ?? "9")).slice(0, 8);
  const name = (id: string) => base.people.find((p) => p.id === id)?.full_name ?? "Usuário";
  return <div>
    <PageHeader title="Gestão de Documentos" subtitle="Acervo, pendências e conformidade documental em um único ambiente." actions={access.canCreate ? <NewDocumentButton /> : undefined} />
    <ModuleNotice error={base.error} />
    {!base.loading && base.documents.length === 0 ? <EmptyState title="Seu acervo documental começa aqui" text="Nenhum documento cadastrado. Crie uma categoria e envie o primeiro arquivo para iniciar o controle de versões e aprovações." action={access.canCreate ? <NewDocumentButton /> : undefined} /> : <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-7">
        <Kpi label="Total" value={k.total} /><Kpi label="Publicados" value={k.publicados} /><Kpi label="Pendentes" value={k.pendentes} /><Kpi label="Em revisão" value={k.revisao} /><Kpi label="Vencidos" value={k.vencidos} alert /><Kpi label="Revisão próxima" value={k.proximos} /><Kpi label="Arquivados" value={k.arquivados} />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="p-5"><h2 className="font-semibold">Documentos por categoria</h2><div className="h-72">{byCategory.length ? <ResponsiveContainer><BarChart data={byCategory}><CartesianGrid strokeDasharray="3 3" stroke="var(--border)" /><XAxis dataKey="name" fontSize={11} /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" name="Documentos" fill="var(--chart-1)" radius={[6,6,0,0]} /></BarChart></ResponsiveContainer> : <ChartEmpty />}</div></Card>
        <Card className="p-5"><h2 className="font-semibold">Situação do acervo</h2><div className="h-72">{statusData.length ? <ResponsiveContainer><PieChart><Pie data={statusData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={100} paddingAngle={3}>{statusData.map((s, i) => <Cell key={s.name} fill={`var(--chart-${(i % 5) + 1})`} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer> : <ChartEmpty />}</div></Card>
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-1"><div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Documentos recentes</h2><Button variant="ghost" size="sm" asChild><Link to="/documentos/biblioteca">Ver biblioteca</Link></Button></div><ul className="divide-y">{base.documents.slice(0, 7).map((d) => <li key={d.id}><Link to="/documentos/$id" params={{ id: d.id }} className="block py-3 hover:text-primary"><p className="font-medium">{d.title}</p><p className="mt-1 text-xs text-muted-foreground">{name(d.author_id)} · {formatDate(d.updated_at)}</p></Link></li>)}</ul></Card>
        <Card className="p-5"><div className="mb-3 flex items-center gap-2"><Clock3 className="size-4 text-primary" /><h2 className="font-semibold">Fila de aprovação</h2></div><ul className="divide-y">{pending.slice(0, 7).map((s) => <li key={s.id}><Link to="/documentos/workflows" className="block py-3 hover:text-primary"><p className="font-medium">{base.documents.find((d) => d.id === s.workflow!.document_id)?.title ?? "Documento"}</p><p className="mt-1 text-xs text-muted-foreground">{s.name} · {name(s.responsible_id)} · {formatDate(s.deadline)}</p></Link></li>)}{pending.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">Nenhuma pendência.</li>}</ul>{pending.length > 0 && <Button variant="outline" size="sm" className="mt-3" asChild><Link to="/documentos/workflows">Abrir fila <ArrowRight className="size-4" /></Link></Button>}</Card>
        <Card className="p-5"><div className="mb-3 flex items-center gap-2"><AlertCircle className="size-4 text-warning" /><h2 className="font-semibold">Revisões e vencimentos</h2></div><ul className="divide-y">{alerts.map((d) => <li key={d.id}><Link to="/documentos/biblioteca" search={{ status: effectiveStatus(d) === "vencido" ? "vencido" : "all" }} className="block py-3 hover:text-primary"><div className="flex items-start justify-between gap-2"><p className="font-medium">{d.title}</p><DocumentStatusBadge doc={d} /></div><p className="mt-1 text-xs text-muted-foreground">Revisão: {formatDate(d.review_date)}</p></Link></li>)}{alerts.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground"><CheckCircle2 className="mx-auto mb-2 size-5 text-success" />Nenhum alerta.</li>}</ul></Card>
      </div>
    </>}
  </div>;
}
function Kpi({ label, value, alert }: { label: string; value: number; alert?: boolean }) { return <Card className="p-4"><div className="flex items-center gap-2 text-xs text-muted-foreground">{alert ? <AlertCircle className="size-3.5 text-destructive" /> : <FileText className="size-3.5 text-primary" />}{label}</div><p className="mt-2 text-3xl font-extrabold text-primary">{value}</p></Card>; }
function ChartEmpty() { return <div className="grid h-full place-items-center text-sm text-muted-foreground">Sem dados para o gráfico.</div>; }
