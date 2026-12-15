import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Link2 } from "lucide-react";
import { toast } from "sonner";
import { friendlyError, rpc } from "@/lib/ged/data";
import { newShareToken, sha256Hex } from "@/lib/ged/logic";
import type { GedDocument } from "@/lib/ged/types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, InfoNote } from "./Common";

export function ShareDialog({ document, onClose }: { document: GedDocument; onClose: () => void }) {
  const [expires, setExpires] = useState(() => { const d = new Date(Date.now() + 7 * 86400000); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); });
  const [password, setPassword] = useState(""); const [allowDownload, setAllowDownload] = useState(true); const [link, setLink] = useState(""); const [busy, setBusy] = useState(false); const qc = useQueryClient();
  async function create() {
    setBusy(true);
    try { const token = newShareToken(); const tokenHash = await sha256Hex(token);
      await rpc("ged_create_share", { _input: { document_id: document.id, token_hash: tokenHash, expires_at: new Date(expires).toISOString(), password: password || null, allow_download: allowDownload } });
      setLink(`${window.location.origin}/compartilhar/${token}`); await qc.invalidateQueries({ queryKey: ["ged"] });
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  }
  async function copy() { await navigator.clipboard.writeText(link); toast.success("Link copiado"); }
  return <Dialog open onOpenChange={(o) => !o && onClose()}><DialogContent><DialogHeader><DialogTitle>Compartilhamento seguro</DialogTitle><DialogDescription>O link abre somente a versão vigente de {document.title}. Todo acesso será registrado.</DialogDescription></DialogHeader>
    {!link ? <><Field label="Validade do link" required><Input type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} /></Field><Field label="Senha de acesso" hint="Opcional. A senha é armazenada com hash e não aparece na auditoria."><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={200} /></Field><label className="flex items-center gap-2 text-sm"><Checkbox checked={allowDownload} onCheckedChange={(v) => setAllowDownload(v === true)} /> Permitir download da versão</label><InfoNote>O token tem 256 bits e somente seu hash é salvo. O link pode ser revogado a qualquer momento.</InfoNote></> : <div className="space-y-3"><Field label="Link gerado"><div className="flex gap-2"><Input readOnly value={link} /><Button variant="outline" onClick={copy}><Copy className="size-4" /></Button></div></Field>{password && <InfoNote>Envie a senha por um canal separado. Ela não poderá ser recuperada.</InfoNote>}<Button variant="outline" onClick={copy}><Link2 className="size-4" /> Copiar link</Button></div>}
    <DialogFooter><Button variant="outline" onClick={onClose}>Fechar</Button>{!link && <Button disabled={busy} onClick={create}>{busy ? "Gerando…" : "Gerar link seguro"}</Button>}</DialogFooter>
  </DialogContent></Dialog>;
}
