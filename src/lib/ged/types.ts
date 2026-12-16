export type DocumentStatus =
  | "rascunho" | "em_revisao" | "pendente_aprovacao" | "reprovado"
  | "aguardando_assinatura" | "publicado" | "vencido" | "arquivado" | "descartado";
export type Confidentiality = "publico" | "interno" | "confidencial" | "restrito";
export type AttributeType = "texto" | "numero" | "data" | "lista" | "booleano";
export type VersionStatus = "enviando" | "rascunho" | "pendente_aprovacao" | "reprovado" | "aguardando_assinatura" | "publicado" | "substituida";

export type GedCategory = {
  id: string; name: string; description: string | null; parent_id: string | null; template_id: string | null;
  retention_days: number | null; review_interval_days: number | null; created_at: string;
};
export type GedAttribute = {
  id: string; category_id: string; name: string; type: AttributeType; required: boolean;
  validation_rule: string | null; options: string[]; position: number;
};
export type GedTemplate = {
  id: string; name: string; description: string | null; content: string; variables: string[]; active: boolean;
  created_by: string | null; created_at: string; updated_at: string;
};
export type GedDocument = {
  id: string; title: string; category_id: string; template_id: string | null; author_id: string;
  status: DocumentStatus; confidentiality: Confidentiality; review_date: string | null;
  published_version_id: string | null; created_at: string; updated_at: string; archived_at: string | null;
  /** Optional until the columns exist in ged_documents. */
  produto?: string | null; lote?: string | null; validade?: string | null;
};
export type GedVersion = {
  id: string; document_id: string; version_number: number; file_path: string; file_name: string;
  mime_type: string | null; size_bytes: number | null; status: VersionStatus; is_published: boolean;
  reason: string | null; author_id: string; ocr_content: string | null; file_sha256: string | null;
  created_at: string; published_at: string | null;
};
export type GedWorkflow = {
  id: string; document_id: string; version_id: string; created_by: string; current_step: number;
  status: "em_andamento" | "aprovado" | "reprovado" | "cancelado"; requires_signature: boolean;
  created_at: string; completed_at: string | null;
};
export type GedWorkflowStep = {
  id: string; workflow_id: string; step_order: number; name: string; responsible_id: string;
  deadline: string | null; status: "aguardando" | "pendente" | "aprovado" | "reprovado";
  comments: string | null; decided_at: string | null; decided_by: string | null;
};
export type GedSignature = {
  id: string; version_id: string; signer_id: string; signer_email: string; status: "pendente" | "assinado" | "recusado";
  requested_by: string; requested_at: string; signed_at: string | null; signature_hash: string | null; statement: string | null;
};
export type GedShare = {
  id: string; document_id: string; version_id: string; token_hash: string; expires_at: string;
  created_by: string; created_at: string; revoked_at: string | null; allow_download: boolean; has_password: boolean;
};
export type GedAudit = {
  id: number; user_id: string | null; user_email: string | null; document_id: string | null;
  version_id: string | null; action: string; details: Record<string, unknown>; created_at: string;
};
export type GedRetention = {
  id: string; document_id: string; retention_days: number; retention_start: string; retention_end: string;
  disposal_status: "em_guarda" | "elegivel" | "aprovado" | "descartado"; legal_hold: boolean;
  approved_by: string | null; disposal_date: string | null; notes: string | null;
};
export type GedSettings = {
  id: string; notifications_enabled: boolean; review_alert_days: number; approval_alert_days: number;
  retention_days: number; auto_disposal: boolean; watermark_enabled: boolean; watermark_text: string;
  signature_provider: string; storage_provider: string; ocr_enabled: boolean; max_upload_mb: number;
  allowed_extensions: string[]; integrations: Record<string, unknown>; updated_at: string;
};
export type GedGroup = { id: string; name: string; description: string | null; department: string | null; created_at: string };
export type GedPermission = {
  id: string; category_id: string; group_id: string | null; user_id: string | null;
  can_read: boolean; can_edit: boolean; can_approve: boolean; can_download: boolean;
  can_share: boolean; can_admin: boolean; can_dispose: boolean;
};
export type GedPerson = { id: string; full_name: string | null; email: string; active: boolean; area: string | null };
export type GedOcrJob = { id: string; version_id: string; status: "pendente" | "processando" | "concluido" | "falhou" | "nao_suportado"; error_message: string | null; processed_at: string | null };
export type GedReportSchedule = { id: string; report_type: string; frequency: "diario" | "semanal" | "mensal"; format: "csv" | "xlsx" | "pdf"; recipients: string[]; filters: Record<string, unknown>; active: boolean; created_by: string; created_at: string; last_sent_at: string | null };
