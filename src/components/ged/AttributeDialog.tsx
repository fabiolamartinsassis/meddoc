import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { gedDb, friendlyError } from "@/lib/ged/data";
import type { GedAttribute } from "@/lib/ged/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field } from "./Common";

export function AttributeDialog({ categoryId, attribute, onClose }: { categoryId: string; attribute: GedAttribute | null; onClose: () => void }) {
  const [name, setName] = useState(attribute?.name ?? ""); const [type, setType] = useState(attribute?.type ?? "texto"); const [required, setRequired] = useState(attribute?.required ?? false); const [options, setOptions] = useState(attribute?.options.join(", ") ?? ""); const [rule, setRule] = useState(attribute?.validation_rule ?? ""); const [busy, setBusy] = useState(false); const qc = useQueryClient();
  async function save() { if (!name.trim()) return; setBusy(true); try { const payload = { category_id: categoryId, name: name.trim(), type, required, options: type === "lista" ? options.split(",").map((o) => o.trim()).filter(Boolean) : [], validation_rule: rule.trim() }; if (rule.trim()) new RegExp(rule.trim());
    const { error } = attribute ? await gedDb.from("ged_attributes").update(payload).eq("id", attribute.id) : await gedDb.from("ged_attributes").insert(payload); if (error) throw error; await qc.invalidateQueries({ queryKey: ["ged"] }); toast.success("Metadado salvo"); onClose(); } catch (e) { toast.error(e instanceof SyntaxError ? "Expressão de validação inválida." : friendlyError(e)); } finally { setBusy(false); } }
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>{attribute ? "Editar metadado" : "Novo metadado"}</DialogTitle></DialogHeader><Field label="Nome" required><Input value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="Tipo"><Select value={type} onValueChange={(v) => setType(v as typeof type)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["texto","numero","data","lista","booleano"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></Field>{type === "lista" && <Field label="Opções" hint="Separe por vírgulas."><Input value={options} onChange={(e) => setOptions(e.target.value)} /></Field>}<Field label="Regra de validação" hint="Expressão regular opcional, por exemplo: ^[A-Z]{3}-[0-9]{4}$"><Input value={rule} onChange={(e) => setRule(e.target.value)} /></Field><label className="flex items-center gap-2 text-sm"><Checkbox checked={required} onCheckedChange={(v) => setRequired(v === true)} /> Campo obrigatório</label><DialogFooter><Button variant="outline" onClick={onClose}>Cancelar</Button><Button disabled={busy} onClick={save}>Salvar</Button></DialogFooter></DialogContent></Dialog>;
}
