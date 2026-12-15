import type { GedVersion } from "@/lib/ged/types";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "./Common";

export function VersionCompare({ left, right }: { left: GedVersion; right: GedVersion }) {
  const leftLines = (left.ocr_content ?? "").split("\n"); const rightLines = (right.ocr_content ?? "").split("\n");
  const leftSet = new Set(leftLines); const rightSet = new Set(rightLines);
  return <div className="grid gap-4 lg:grid-cols-2">{[{ v: left, lines: leftLines, other: rightSet }, { v: right, lines: rightLines, other: leftSet }].map(({ v, lines, other }) => <Card key={v.id} className="min-w-0 p-4"><h3 className="font-semibold">Versão {v.version_number}</h3><p className="text-xs text-muted-foreground">{v.file_name} · {formatDateTime(v.created_at)}</p><p className="mt-2 whitespace-pre-wrap text-sm"><strong>Justificativa:</strong> {v.reason || "—"}</p><div className="mt-4 max-h-[500px] overflow-auto rounded-lg border bg-muted/20 p-3 font-mono text-xs">{lines.length === 1 && !lines[0] ? <p className="text-muted-foreground">Sem texto extraído para comparação.</p> : lines.map((line, i) => <div key={i} className={line && !other.has(line) ? "bg-warning/20 px-1" : "px-1"}>{line || " "}</div>)}</div></Card>)}</div>;
}
