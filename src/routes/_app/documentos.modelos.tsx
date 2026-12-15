import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Edit, FileOutput, FileType2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { gedDb, useGedAccess, useGedBase } from "@/lib/ged/data";
import type { GedTemplate } from "@/lib/ged/types";
import { PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, formatDate, headMeta, ModuleNotice } from "@/components/ged/Common";
import { TemplateDialog } from "@/components/ged/TemplateDialog";
import { GenerateTemplateDialog } from "@/components/ged/GenerateTemplateDialog";

export const Route = createFileRoute("/_app/documentos/modelos")({ head: () => headMeta("Modelos de Documentos", "Criação de modelos dinâmicos e geração de documentos padronizados."), component: TemplatesPage });
function TemplatesPage() {
  const base = useGedBase(); const access = useGedAccess(); const qc = useQueryClient(); const [editing, setEditing] = useState<GedTemplate | null | undefined>(undefined); const [generating, setGenerating] = useState<GedTemplate | null>(null);
  async function remove(t: GedTemplate) { if (!confirm(`Excluir o modelo ${t.name}?`)) return; const { error } = await gedDb.from("ged_templates").delete().eq("id", t.id); if (error) toast.error(error.message); else { toast.success("Modelo excluído"); qc.invalidateQueries({ queryKey: ["ged"] }); } }
  return <div><PageHeader title="Modelos de documentos" subtitle="Padronize conteúdos e gere documentos com campos preenchidos automaticamente." actions={access.canAdmin ? <Button onClick={() => setEditing(null)}><Plus className="size-4" /> Novo modelo</Button> : undefined} /><ModuleNotice error={base.error} />{base.templates.length === 0 && !base.loading ? <EmptyState icon={<FileType2 className="size-7" />} title="Nenhum modelo cadastrado" text="Crie um modelo com campos como {{titulo}} e {{departamento}} para gerar documentos padronizados." action={access.canAdmin ? <Button onClick={() => setEditing(null)}>Criar primeiro modelo</Button> : undefined} /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{base.templates.map((t) => <Card key={t.id} className="flex flex-col p-5"><h2 className="font-semibold">{t.name}</h2><p className="mt-1 flex-1 text-sm text-muted-foreground">{t.description || "Sem descrição"}</p><p className="mt-3 text-xs text-muted-foreground">Atualizado em {formatDate(t.updated_at)}</p><div className="mt-4 flex flex-wrap gap-2">{access.canCreate && <Button size="sm" onClick={() => setGenerating(t)}><FileOutput className="size-4" /> Gerar documento</Button>}{access.canAdmin && <><Button size="icon" variant="ghost" onClick={() => setEditing(t)}><Edit className="size-4" /></Button><Button size="icon" variant="ghost" onClick={() => remove(t)}><Trash2 className="size-4 text-destructive" /></Button></>}</div></Card>)}</div>}{editing !== undefined && <TemplateDialog template={editing} onClose={() => setEditing(undefined)} />}{generating && <GenerateTemplateDialog template={generating} onClose={() => setGenerating(null)} />}</div>;
}
