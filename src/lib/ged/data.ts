import type { SupabaseClient } from "@supabase/supabase-js";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePermissions } from "@/hooks/use-permissions";
import type { GedAttribute, GedCategory, GedDocument, GedPerson, GedSettings, GedTemplate, GedVersion } from "./types";

// External MEDGES database. Module tables use the ged_ prefix; generated types stay untouched.
export const gedDb = supabase as unknown as SupabaseClient;
export const GED_BUCKET = "ged-documents";

export function notInstalled(error: unknown) {
  const e = error as { code?: string; message?: string } | null;
  return !!e && (e.code === "42P01" || e.code === "PGRST205" || (/ged_|schema cache/i.test(e.message ?? "") && /not find|does not exist/i.test(e.message ?? "")));
}
export async function rows<T>(promise: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const { data, error } = await promise;
  if (error) { if (notInstalled(error)) return []; throw error; }
  return (data ?? []) as T[];
}
export async function one<T>(promise: PromiseLike<{ data: unknown; error: unknown }>): Promise<T | null> {
  return (await rows<T>(promise))[0] ?? null;
}
export function friendlyError(error: unknown) {
  if (notInstalled(error)) return "O módulo aguarda a instalação do script no banco externo.";
  const e = error as { message?: string; code?: string } | null;
  if (e?.code === "42501") return e.message || "Você não tem permissão para esta ação.";
  return e?.message || "Não foi possível concluir a operação.";
}

export const documentsQuery = queryOptions({ queryKey: ["ged", "documents"], queryFn: () => rows<GedDocument>(gedDb.from("ged_documents").select("*").order("updated_at", { ascending: false }).limit(3000)) });
export const versionsQuery = queryOptions({ queryKey: ["ged", "versions"], queryFn: () => rows<GedVersion>(gedDb.from("ged_document_versions").select("*").order("created_at", { ascending: false }).limit(6000)) });
export const categoriesQuery = queryOptions({ queryKey: ["ged", "categories"], queryFn: () => rows<GedCategory>(gedDb.from("ged_categories").select("*").order("name")) });
export const attributesQuery = queryOptions({ queryKey: ["ged", "attributes"], queryFn: () => rows<GedAttribute>(gedDb.from("ged_category_attributes").select("*").order("position")) });
export const templatesQuery = queryOptions({ queryKey: ["ged", "templates"], queryFn: () => rows<GedTemplate>(gedDb.from("ged_templates").select("*").order("name")) });
export const peopleQuery = queryOptions({ queryKey: ["ged", "people"], queryFn: async () => {
  const { data, error } = await supabase.from("profiles").select("id, full_name, email, active, area").eq("active", true).order("full_name");
  if (error) throw error; return (data ?? []) as GedPerson[];
} });

export const DEFAULT_SETTINGS: Omit<GedSettings, "id" | "updated_at"> = {
  notifications_enabled: true, review_alert_days: 30, approval_alert_days: 2, retention_days: 1825,
  auto_disposal: false, watermark_enabled: true, watermark_text: "CÓPIA NÃO CONTROLADA — DOCUMENTO PENDENTE",
  signature_provider: "interno", storage_provider: "MEDGES", ocr_enabled: true, max_upload_mb: 50,
  allowed_extensions: ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "png", "jpg", "jpeg"], integrations: {},
};
export const settingsQuery = queryOptions({ queryKey: ["ged", "settings"], queryFn: async () => one<GedSettings>(gedDb.from("ged_settings").select("*").order("updated_at", { ascending: false }).limit(1)) });

export function useGedBase() {
  const documents = useQuery(documentsQuery);
  const versions = useQuery(versionsQuery);
  const categories = useQuery(categoriesQuery);
  const attributes = useQuery(attributesQuery);
  const templates = useQuery(templatesQuery);
  const people = useQuery(peopleQuery);
  const settings = useQuery(settingsQuery);
  return { documents: documents.data ?? [], versions: versions.data ?? [], categories: categories.data ?? [], attributes: attributes.data ?? [], templates: templates.data ?? [], people: people.data ?? [], settings: settings.data ?? null, loading: documents.isLoading || versions.isLoading || categories.isLoading, error: documents.error ?? versions.error ?? categories.error ?? templates.error ?? people.error };
}
export function useGedAccess() {
  const { can } = usePermissions();
  return { canView: can("ged_ver"), canCreate: can("ged_criar"), canApprove: can("ged_aprovar"), canAdmin: can("ged_admin"), canReports: can("ged_relatorios") };
}
// Baixa o arquivo pela sessão do usuário (acesso checado pelo banco a cada leitura) e devolve um endereço local temporário.
export async function signedFileUrl(path: string) {
  const { data, error } = await gedDb.storage.from(GED_BUCKET).download(path);
  if (error) throw error;
  return URL.createObjectURL(data);
}
export async function rpc<T>(name: string, args: Record<string, unknown>) {
  const { data, error } = await gedDb.rpc(name, args);
  if (error) throw error;
  return data as T;
}
