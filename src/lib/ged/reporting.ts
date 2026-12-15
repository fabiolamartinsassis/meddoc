export function scheduleIsDue(schedule: { frequency: "diario" | "semanal" | "mensal"; last_sent_at: string | null }, now = new Date()) {
  if (!schedule.last_sent_at) return true;
  const last = new Date(schedule.last_sent_at);
  if (Number.isNaN(last.getTime())) return false;
  const next = new Date(last);
  if (schedule.frequency === "diario") next.setUTCDate(next.getUTCDate() + 1);
  else if (schedule.frequency === "semanal") next.setUTCDate(next.getUTCDate() + 7);
  else next.setUTCMonth(next.getUTCMonth() + 1);
  return now >= next;
}

/** Neutraliza fórmulas de planilha (=, +, -, @, tab, CR) e escapa aspas. */
export function csvCell(value: unknown) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function csvText(rows: Record<string, unknown>[]) {
  if (!rows.length) return "Sem dados";
  const headers = Object.keys(rows[0]!);
  return [headers.join(";"), ...rows.map((row) => headers.map((key) => csvCell(row[key])).join(";"))].join("\n");
}

export function escapeReportHtml(value: unknown) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}
