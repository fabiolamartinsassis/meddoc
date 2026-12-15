import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { gedDb, friendlyError, useGedBase } from "@/lib/ged/data";
import type { GedCategory } from "@/lib/ged/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, InfoNote } from "./Common";

export function CategoryDialog({ category, onClose }: { category: GedCategory | null; onClose: () => void }) {
  const base = useGedBase(); const qc = useQueryClient(); const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: category?.name ?? "", description: category?.description ?? "", parent_id: category?.parent_id ?? "none", retention_days: String(category?.retention_days ?? 1825), review_interval_days: String(category?.review_interval_days ?? 365), template_id: category?.template_id ?? "none" });
  async function save() { if (!form.name.trim()) { toast.error("Informe o nome da categoria."); return; } setBusy(true);
    try { const payload = { name: form.name.trim(), description: form.description.trim(), parent_id: form.parent_id === "none" ? null : form.parent_id, retention_days: Number(form.retention_days), review_interval_days: Number(form.review_interval_days), template_id: form.template_id === "none" ? null : form.template_id };
      const { error } = category ? await gedDb.from("ged_categories").update(payload).eq("id", category.id) : await gedDb.from("ged_categories").insert(payload); if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["ged"] }); toast.success("Categoria salva"); onClose();
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); } }
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>{category ? "Editar categoria" : "Nova categoria"}</DialogTitle><DialogDescription>Defina classificação, retenção e periodicidade de revisão.</DialogDescription></DialogHeader><div className="space-y-4"><Field label="Nome" required><Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></Field><Field label="Descrição"><Input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} /></Field><Field label="Categoria superior"><Select value={form.parent_id} onValueChange={(v) => setForm((f) => ({ ...f, parent_id: v }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Nenhuma</SelectItem>{base.categories.filter((c) => c.id !== category?.id).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></Field><Field label="Modelo de documento"><Select value={form.template_id} onValueChange={(v) => setForm((f) => ({ ...f, template_id: v }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Nenhum</SelectItem>{base.templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent></Select></Field><div className="grid grid-cols-2 gap-4"><Field label="Retenção mínima (dias)" required><Input type="number" min="0" max="36500" value={form.retention_days} onChange={(e) => setForm((f) => ({ ...f, retention_days: e.target.value }))} /></Field><Field label="Revisão periódica (dias)" required><Input type="number" min="1" max="3650" value={form.review_interval_days} onChange={(e) => setForm((f) => ({ ...f, review_interval_days: e.target.value }))} /></Field></div><InfoNote>As permissões por pessoa e grupo são configuradas no submódulo Acessos. Os perfis gerais continuam na Gestão de Acessos do MEDGES.</InfoNote></div><DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={busy} onClick={save}>{busy ? "Salvando…" : "Salvar categoria"}</Button></DialogFooter></DialogContent></Dialog>;
}
