import type { ReactNode } from "react";
import { AlertTriangle, FileText, Info } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CONFIDENTIALITY_LABELS, STATUS_LABELS, VERSION_LABELS, effectiveStatus } from "@/lib/ged/logic";
import type { Confidentiality, DocumentStatus } from "@/lib/ged/types";

export function ModuleNotice({ error }: { error?: unknown }) {
  if (!error) return null;
  return <div role="alert" className="mb-5 flex gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" /><div><strong>Módulo aguardando instalação</strong><p className="mt-1 text-muted-foreground">Execute o script de Gestão de Documentos no banco externo para habilitar as gravações e o acervo.</p></div></div>;
}
export function EmptyState({ title, text, action, icon }: { title: string; text: string; action?: ReactNode; icon?: ReactNode }) {
  return <Card className="flex flex-col items-center px-6 py-14 text-center"><div className="mb-4 grid size-14 place-items-center rounded-2xl bg-accent text-primary">{icon ?? <FileText className="size-7" />}</div><h2 className="text-xl font-bold">{title}</h2><p className="mt-2 max-w-lg text-sm text-muted-foreground">{text}</p>{action && <div className="mt-5">{action}</div>}</Card>;
}
export function StatusBadge({ status }: { status: DocumentStatus }) {
  const variant = status === "publicado" ? "default" : status === "vencido" || status === "reprovado" || status === "descartado" ? "destructive" : "secondary";
  return <Badge variant={variant}>{STATUS_LABELS[status]}</Badge>;
}
export function DocumentStatusBadge({ doc }: { doc: { status: DocumentStatus; review_date: string | null } }) { return <StatusBadge status={effectiveStatus(doc)} />; }
export function VersionBadge({ status }: { status: string }) { return <Badge variant={status === "publicado" ? "default" : status === "reprovado" ? "destructive" : "outline"}>{VERSION_LABELS[status] ?? status}</Badge>; }
export function ConfidentialityBadge({ value }: { value: Confidentiality }) { return <Badge variant={value === "restrito" || value === "confidencial" ? "outline" : "secondary"}>{CONFIDENTIALITY_LABELS[value]}</Badge>; }
export function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: ReactNode }) {
  return <label className="block space-y-1.5 text-sm"><span className="font-medium">{label}{required && <span className="text-destructive"> *</span>}</span>{children}{hint && <span className="block text-xs text-muted-foreground">{hint}</span>}</label>;
}
export function InfoNote({ children }: { children: ReactNode }) { return <div className="flex gap-2 rounded-xl bg-accent/60 p-4 text-sm text-muted-foreground"><Info className="mt-0.5 size-4 shrink-0 text-primary" /><div>{children}</div></div>; }
export function NewDocumentButton() { return <Button asChild><Link to="/documentos/novo">Novo documento</Link></Button>; }
export function formatDate(value?: string | null) { return value ? new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString("pt-BR") : "—"; }
export function formatDateTime(value?: string | null) { return value ? new Date(value).toLocaleString("pt-BR") : "—"; }
export const headMeta = (title: string, description: string) => ({ meta: [
  { title: `${title} · Gestão de Documentos · MEDGES` }, { name: "description", content: description },
  { property: "og:title", content: `${title} · MEDGES` }, { property: "og:description", content: description },
  { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
] });
