import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { gedDb, friendlyError } from "@/lib/ged/data";
import { templateVariables } from "@/lib/ged/logic";
import type { GedTemplate } from "@/lib/ged/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, InfoNote } from "./Common";

export function TemplateDialog({ template, onClose }: { template: GedTemplate | null; onClose: () => void }) {
  const [name, setName] = useState(template?.name ?? ""); const [description, setDescription] = useState(template?.description ?? ""); const [content, setContent] = useState(template?.content ?? ""); const [busy, setBusy] = useState(false); const qc = useQueryClient();
  async function save() { if (!name.trim() || !content.trim()) { toast.error("Informe nome e conteúdo."); return; } setBusy(true); try { const payload = { name: name.trim(), description: description.trim(), content, variables: templateVariables(content) }; const { error } = template ? await gedDb.from("ged_templates").update(payload).eq("id", template.id) : await gedDb.from("ged_templates").insert(payload); if (error) throw error; await qc.invalidateQueries({ queryKey: ["ged"] }); toast.success("Modelo salvo"); onClose(); } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); } }
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>{template ? "Editar modelo" : "Novo modelo"}</DialogTitle><DialogDescription>Crie o conteúdo em texto ou HTML simples e insira campos dinâmicos com chaves duplas.</DialogDescription></DialogHeader><div className="grid gap-4 sm:grid-cols-2"><Field label="Nome" required><Input value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="Descrição"><Input value={description} onChange={(e) => setDescription(e.target.value)} /></Field></div><Field label="Conteúdo do modelo" required hint="Exemplo: {{titulo}}, {{departamento}}, {{responsavel}}, {{data}}."><Textarea className="min-h-80 font-mono text-sm" value={content} onChange={(e) => setContent(e.target.value)} /></Field><InfoNote>O gerador detecta automaticamente todos os campos entre chaves. O documento gerado entra no mesmo fluxo de revisão, aprovação e versionamento dos demais.</InfoNote><DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={busy} onClick={save}>Salvar modelo</Button></DialogFooter></DialogContent></Dialog>;
}
