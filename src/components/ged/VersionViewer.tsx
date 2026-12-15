import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { versionObjectUrl, downloadVersion } from "@/lib/ged/files";
import type { GedSettings, GedVersion } from "@/lib/ged/types";
import { Button } from "@/components/ui/button";

export function VersionViewer({ version, settings }: { version: GedVersion; settings: Pick<GedSettings, "watermark_enabled" | "watermark_text"> }) {
  const [url, setUrl] = useState(""); const [text, setText] = useState(""); const [error, setError] = useState("");
  useEffect(() => { let active = true; let objectUrl = ""; setUrl(""); setError("");
    versionObjectUrl(version, settings.watermark_enabled, settings.watermark_text).then(async (u) => { if (!active) { if (u.startsWith("blob:")) URL.revokeObjectURL(u); return; } objectUrl = u; setUrl(u);
      if (version.mime_type?.startsWith("text/") || version.file_name.toLowerCase().endsWith(".txt")) { const r = await fetch(u); if (active) setText((await r.text()).slice(0, 200000)); }
    }).catch((e) => active && setError(e instanceof Error ? e.message : "Não foi possível visualizar.")); return () => { active = false; if (objectUrl.startsWith("blob:")) URL.revokeObjectURL(objectUrl); };
  }, [version.id, version.file_path, settings.watermark_enabled, settings.watermark_text]);
  const pdf = version.mime_type === "application/pdf" || version.file_name.toLowerCase().endsWith(".pdf");
  const image = version.mime_type?.startsWith("image/") || /\.(png|jpe?g)$/i.test(version.file_name);
  return <div className="rounded-xl border bg-muted/20 p-3"><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2 text-sm"><FileText className="size-4 text-primary" /><span className="font-medium">{version.file_name}</span></div><Button size="sm" variant="outline" onClick={() => downloadVersion(version, settings.watermark_enabled, settings.watermark_text)}><Download className="size-4" /> Baixar</Button></div>
    {error && <p className="p-8 text-center text-sm text-destructive">{error}</p>}{!error && !url && <p className="p-8 text-center text-sm text-muted-foreground">Carregando visualizador…</p>}
    {url && pdf && <iframe title={`Documento ${version.file_name}`} src={url} className="h-[680px] w-full rounded-lg bg-card" />}
    {url && image && <div className="relative flex max-h-[680px] min-h-80 items-center justify-center overflow-auto rounded-lg bg-muted p-4"><img src={url} alt={version.file_name} className="max-h-[640px] max-w-full object-contain" />{settings.watermark_enabled && !version.is_published && <span className="pointer-events-none absolute rotate-[-25deg] text-center text-2xl font-bold text-destructive/30">{settings.watermark_text}</span>}</div>}
    {url && !pdf && !image && (version.mime_type?.startsWith("text/") || version.file_name.toLowerCase().endsWith(".txt")) && <pre className="max-h-[680px] overflow-auto whitespace-pre-wrap rounded-lg bg-card p-5 text-sm">{text}</pre>}
    {url && !pdf && !image && !version.mime_type?.startsWith("text/") && !version.file_name.toLowerCase().endsWith(".txt") && <div className="p-12 text-center text-sm text-muted-foreground">A pré-visualização deste formato não está disponível. Baixe o arquivo para abri-lo no aplicativo correspondente.</div>}
  </div>;
}
