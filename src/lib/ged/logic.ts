import type { AttributeType, Confidentiality, DocumentStatus, GedAttribute, GedDocument, GedVersion } from "./types";

export const STATUS_LABELS: Record<DocumentStatus, string> = {
  rascunho: "Rascunho", em_revisao: "Em revisão", pendente_aprovacao: "Pendente de aprovação",
  reprovado: "Reprovado", aguardando_assinatura: "Aguardando assinatura", publicado: "Publicado",
  vencido: "Vencido", arquivado: "Arquivado", descartado: "Descartado",
};
export const CONFIDENTIALITY_LABELS: Record<Confidentiality, string> = {
  publico: "Público interno", interno: "Interno", confidencial: "Confidencial", restrito: "Restrito",
};
export const ATTRIBUTE_LABELS: Record<AttributeType, string> = { texto: "Texto", numero: "Número", data: "Data", lista: "Lista de opções", booleano: "Sim/Não" };
export const VERSION_LABELS: Record<string, string> = {
  enviando: "Enviando arquivo", rascunho: "Rascunho", pendente_aprovacao: "Pendente de aprovação",
  reprovado: "Reprovada", aguardando_assinatura: "Aguardando assinatura", publicado: "Vigente", substituida: "Substituída",
};

export function isoDay(date = new Date()) { return date.toISOString().slice(0, 10); }
export function addDays(day: string, days: number) {
  const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}
export function effectiveStatus(doc: Pick<GedDocument, "status" | "review_date">, today = isoDay()): DocumentStatus {
  if (doc.status === "publicado" && doc.review_date && doc.review_date < today) return "vencido";
  return doc.status;
}
export function isReviewDue(doc: Pick<GedDocument, "status" | "review_date">, alertDays: number, today = isoDay()) {
  return doc.status === "publicado" && !!doc.review_date && doc.review_date >= today && doc.review_date <= addDays(today, alertDays);
}
export function isRetentionDue(end: string, today = isoDay()) { return end <= today; }

export type DocumentSearchRow = GedDocument & { categoryName?: string | undefined; authorName?: string | undefined; searchText?: string | undefined };
export type DocumentFilters = { q?: string; category?: string; status?: string; author?: string; confidentiality?: string; from?: string; to?: string };
export function filterDocuments<T extends DocumentSearchRow>(documents: T[], filters: DocumentFilters, today = isoDay()) {
  const terms = normalize(filters.q ?? "").split(/\s+/).filter(Boolean);
  return documents.filter((d) => {
    const haystack = normalize(`${d.title} ${d.categoryName ?? ""} ${d.authorName ?? ""} ${d.searchText ?? ""}`);
    if (terms.some((term) => !haystack.includes(term))) return false;
    if (filters.category && filters.category !== "all" && d.category_id !== filters.category) return false;
    if (filters.status && filters.status !== "all" && effectiveStatus(d, today) !== filters.status) return false;
    if (filters.author && filters.author !== "all" && d.author_id !== filters.author) return false;
    if (filters.confidentiality && filters.confidentiality !== "all" && d.confidentiality !== filters.confidentiality) return false;
    const day = d.created_at.slice(0, 10);
    if (filters.from && day < filters.from) return false;
    if (filters.to && day > filters.to) return false;
    return true;
  });
}
export function normalize(value: string) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }

export function documentKpis<T extends Pick<GedDocument, "status" | "review_date">>(documents: T[], alertDays = 30, today = isoDay()) {
  const effective = documents.map((d) => effectiveStatus(d, today));
  return {
    total: documents.length,
    publicados: effective.filter((s) => s === "publicado").length,
    pendentes: effective.filter((s) => s === "pendente_aprovacao").length,
    revisao: effective.filter((s) => s === "em_revisao" || s === "rascunho" || s === "reprovado").length,
    vencidos: effective.filter((s) => s === "vencido").length,
    proximos: documents.filter((d) => isReviewDue(d, alertDays, today)).length,
    arquivados: effective.filter((s) => s === "arquivado").length,
  };
}

export function validateMetadata(attributes: GedAttribute[], values: Record<string, unknown>) {
  const errors: string[] = [];
  for (const attr of attributes) {
    const value = values[attr.id];
    const empty = value == null || (typeof value === "string" && !value.trim());
    if (attr.required && empty) errors.push(`${attr.name}: campo obrigatório.`);
    if (empty) continue;
    if (attr.type === "numero" && (typeof value !== "number" && !/^-?\d+([,.]\d+)?$/.test(String(value)))) errors.push(`${attr.name}: informe um número.`);
    if (attr.type === "data" && !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) errors.push(`${attr.name}: informe uma data válida.`);
    if (attr.type === "lista" && attr.options.length > 0 && !attr.options.includes(String(value))) errors.push(`${attr.name}: escolha uma opção válida.`);
    if (attr.validation_rule) {
      const text = String(value);
      if (attr.validation_rule.length > 200 || text.length > 500 || /\([^)]*[+*}][^)]*\)\s*[+*{]/.test(attr.validation_rule)) { errors.push(`${attr.name}: valor ou regra de validação longos demais.`); continue; }
      try { if (!new RegExp(attr.validation_rule).test(text)) errors.push(`${attr.name}: formato inválido.`); }
      catch { errors.push(`${attr.name}: a regra de validação da categoria é inválida.`); }
    }
  }
  return errors;
}

export function templateVariables(content: string) {
  return [...new Set([...content.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)].map((m) => m[1]).filter((v): v is string => !!v))].sort();
}
const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export function escapeHtml(text: string) { return text.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c); }
export function renderTemplate(content: string, values: Record<string, unknown>) {
  const missing: string[] = [];
  const rendered = content.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, key: string) => {
    const value = values[key];
    if (value == null || String(value).trim() === "") { missing.push(key); return ""; }
    return escapeHtml(String(value));
  });
  return { rendered, missing: [...new Set(missing)] };
}
export function metadataTemplateValues(attributes: GedAttribute[], values: Record<string, unknown>) {
  return Object.fromEntries(attributes.map((a) => [a.name, values[a.id] ?? ""]));
}

export function safeFileName(name: string) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(-140) || "arquivo";
}
export function fileExtension(name: string) { return name.includes(".") ? name.split(".").pop()!.toLowerCase() : ""; }
export function validateFile(file: Pick<File, "name" | "size">, maxMb: number, extensions: string[]) {
  if (file.size <= 0) return "O arquivo está vazio.";
  if (file.size > maxMb * 1024 * 1024) return `O arquivo excede o limite de ${maxMb} MB.`;
  const ext = fileExtension(file.name);
  if (extensions.length > 0 && !extensions.map((x) => x.toLowerCase().replace(/^\./, "")).includes(ext)) return `O formato .${ext || "?"} não é permitido.`;
  return null;
}
export function formatBytes(bytes?: number | null) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
export function nextVersionNumber(versions: Pick<GedVersion, "version_number">[]) { return versions.reduce((max, v) => Math.max(max, v.version_number), 0) + 1; }
export function currentVersion(versions: GedVersion[]) { return versions.find((v) => v.is_published) ?? [...versions].sort((a, b) => b.version_number - a.version_number)[0] ?? null; }
export function canDispose(input: { status: DocumentStatus; legalHold: boolean; retentionEnd: string; disposalStatus: string }, today = isoDay()) {
  if (input.legalHold) return "O documento possui bloqueio legal ou administrativo.";
  if (input.status === "descartado") return "O documento já foi descartado.";
  if (input.disposalStatus !== "aprovado") return "O descarte precisa ser aprovado.";
  if (input.retentionEnd > today) return "O prazo de retenção ainda não terminou.";
  return null;
}
export function disposalEligibility(retention: { legal_hold: boolean; retention_end: string; disposal_status: string }, today = isoDay()) {
  const reason = canDispose({ status: "publicado", legalHold: retention.legal_hold, retentionEnd: retention.retention_end, disposalStatus: retention.disposal_status }, today);
  return { ok: !reason, reason: reason ?? "" };
}
export async function sha256Hex(value: string | ArrayBuffer) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function newShareToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/** Sequential order by Lote (natural: L2 before L10); documents without Lote keep the most recent first, after them. */
export function compareByLote(a: { lote?: string | null; updated_at: string }, b: { lote?: string | null; updated_at: string }) {
  const la = a.lote?.trim() ?? ""; const lb = b.lote?.trim() ?? "";
  if (la && lb) return la.localeCompare(lb, "pt-BR", { numeric: true, sensitivity: "base" }) || b.updated_at.localeCompare(a.updated_at);
  if (la || lb) return la ? -1 : 1;
  return b.updated_at.localeCompare(a.updated_at);
}
