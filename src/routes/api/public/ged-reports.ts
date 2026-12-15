import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { csvText, escapeReportHtml, scheduleIsDue } from "@/lib/ged/reporting";

type Schedule = { id: string; created_by: string | null; report_type: "acervo" | "aprovacoes" | "auditoria" | "conformidade"; frequency: "diario" | "semanal" | "mensal"; format: "csv" | "xlsx" | "pdf"; recipients: string[]; filters: Record<string, unknown>; last_sent_at: string | null };
type ReportRow = Record<string, unknown>;

export const Route = createFileRoute("/api/public/ged-reports")({
  server: { handlers: { POST: async ({ request }) => {
    const denied = await authenticateCronRequest(request); if (denied) return denied;
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) return Response.json({ error: "Serviço não configurado" }, { status: 503 });
    try {
      const { gedAdmin } = await import("@/lib/ged/admin.server"); const admin = await gedAdmin();
      const { data: schedules, error } = await admin.from("ged_report_schedules").select("id,created_by,report_type,frequency,format,recipients,filters,last_sent_at").eq("active", true).limit(200);
      if (error) throw error;
      const due = (schedules as Schedule[] | null)?.filter((s) => scheduleIsDue(s)) ?? [];
      // Sending needs this project's e-mail domain; without it the route reports the service as not configured.
      const senderDomain = process.env["MEDDOC_EMAIL_SENDER_DOMAIN"]; if (!senderDomain) return Response.json({ error: "Serviço de e-mail não configurado" }, { status: 503 });
      let delivered = 0; const failures: string[] = [];
      for (const schedule of due) {
        try {
          const rows = await loadReport(admin, schedule);
          const subject = `MEDDOC · Relatório de ${label(schedule.report_type)}`;
          const html = reportHtml(schedule, rows); const text = schedule.format === "csv" ? csvText(rows) : stripHtml(html);
          const recipients = schedule.recipients.filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)).slice(0, 20);
          if (!recipients.length) throw new Error("Sem destinatários válidos");
          const { sendLovableEmail } = await import("@lovable.dev/email-js");
          for (const recipient of recipients) {
            await sendLovableEmail({ to: recipient, from: { name: "MEDDOC", address: `noreply@${senderDomain.replace(/^notify\./, "")}` }, sender_domain: senderDomain, subject, html, text, purpose: "transactional", label: "ged-report", idempotency_key: `${schedule.id}-${new Date().toISOString().slice(0, 10)}-${recipient}` }, { apiKey, sendUrl: process.env["LOVABLE_SEND_URL"] });
          }
          const { error: updateError } = await admin.from("ged_report_schedules").update({ last_sent_at: new Date().toISOString() }).eq("id", schedule.id); if (updateError) throw updateError;
          delivered++;
        } catch { failures.push(schedule.id); }
      }
      return Response.json({ ok: failures.length === 0, scheduled: due.length, delivered, failed: failures.length }, { status: failures.length ? 207 : 200, headers: { "Cache-Control": "no-store" } });
    } catch { return Response.json({ error: "Não foi possível processar os relatórios" }, { status: 500 }); }
  } } },
});

type Admin = Awaited<ReturnType<typeof import("@/lib/ged/admin.server")["gedAdmin"]>>;
// Os envios usam a chave administrativa, então cada linha é filtrada pelo que o autor do agendamento pode ler.
async function readableIds(admin: Admin, schedule: Schedule, ids: string[]) {
  if (!schedule.created_by || !ids.length) return new Set<string>();
  const { data, error } = await admin.rpc("ged_report_readable_documents", { _uid: schedule.created_by, _ids: [...new Set(ids)] });
  if (error) throw error;
  return new Set(((data as { document_id: string }[] | null) ?? []).map((r) => r.document_id));
}
async function loadReport(admin: Admin, schedule: Schedule): Promise<ReportRow[]> {
  if (schedule.report_type === "auditoria") {
    const { data, error } = await admin.from("ged_audit_logs").select("created_at,action,user_email,document_id").not("document_id", "is", null).order("created_at", { ascending: false }).limit(500); if (error) throw error;
    const allowed = await readableIds(admin, schedule, (data ?? []).map((r) => r.document_id as string));
    return (data ?? []).filter((r) => allowed.has(r.document_id as string)).map((r) => ({ Data: r.created_at, Ação: r.action, Usuário: r.user_email ?? "Sistema", Documento: r.document_id ?? "Sistema" }));
  }
  if (schedule.report_type === "aprovacoes") {
    const { data, error } = await admin.from("ged_workflow_steps").select("name,responsible_id,deadline,status,decided_at,ged_workflows(document_id)").order("deadline").limit(500); if (error) throw error;
    const docOf = (r: { ged_workflows: unknown }) => (r.ged_workflows as { document_id?: string } | null)?.document_id ?? "";
    const allowed = await readableIds(admin, schedule, (data ?? []).map(docOf).filter(Boolean));
    return (data ?? []).filter((r) => allowed.has(docOf(r))).map((r) => ({ Etapa: r.name, Responsável: r.responsible_id, Prazo: r.deadline, Status: r.status, Decisão: r.decided_at }));
  }
  const { data, error } = await admin.from("ged_documents").select("id,title,status,confidentiality,review_date,updated_at").order("updated_at", { ascending: false }).limit(500); if (error) throw error;
  const allowed = await readableIds(admin, schedule, (data ?? []).map((r) => r.id as string));
  return (data ?? []).filter((r) => allowed.has(r.id as string)).filter((r) => schedule.report_type !== "conformidade" || !!r.review_date).map((r) => ({ Documento: r.title, Status: r.status, Confidencialidade: r.confidentiality, Revisão: r.review_date, Atualização: r.updated_at }));
}
function label(type: Schedule["report_type"]) { return ({ acervo: "acervo", aprovacoes: "aprovações", auditoria: "auditoria", conformidade: "conformidade" })[type]; }
function reportHtml(schedule: Schedule, rows: ReportRow[]) {
  const headers = rows.length ? Object.keys(rows[0]!) : ["Resultado"];
  return `<div style="font-family:Arial,sans-serif;color:#26364D"><h1>MEDDOC</h1><h2>Relatório de ${label(schedule.report_type)}</h2><p>Gerado em ${escapeReportHtml(new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }))}. Formato configurado: ${schedule.format.toUpperCase()}. O conteúdo segue no corpo deste e-mail.</p><table style="border-collapse:collapse;width:100%;font-size:12px"><thead><tr>${headers.map((h) => `<th style="text-align:left;background:#26364D;color:white;padding:8px">${escapeReportHtml(h)}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.slice(0, 100).map((row) => `<tr>${headers.map((h) => `<td style="border:1px solid #ddd;padding:7px">${escapeReportHtml(row[h])}</td>`).join("")}</tr>`).join("") : `<tr><td style="padding:12px">Nenhum registro no período.</td></tr>`}</tbody></table>${rows.length > 100 ? `<p>Exibindo 100 de ${rows.length} registros.</p>` : ""}</div>`;
}
function stripHtml(html: string) { return html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); }
