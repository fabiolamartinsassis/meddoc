# Gestão de Documentos (GED)
- Tables use the ged_ prefix and the private ged-documents bucket; they are typed locally in types.ts and read through gedDb, because the module was ported from MEDGES with its own row types.
- RLS is the enforcement boundary. Global ged_* permissions come from role_permissions; category rules apply to users and groups. Approval also requires the designated active step responsible.
- Version files are immutable. Pending revisions never replace the published version; OCR and PDF watermarks operate on copies, never on original uploads.
- Sharing stores only token/password hashes, enforces expiry, revocation, download permission and five failed attempts per 15 minutes; ged_resolve_share is service-role only and public API responses are generic and no-store.
- Retention starts at publication. Disposal requires elapsed retention, eligibility, approval, confirmation and no legal hold; audit history is immutable. The database never deletes storage objects itself (Supabase blocks it); files are removed through the Storage API.
- OCR is lazy browser-only work. Scheduled reports use the cron-authenticated /api/public/ged-reports endpoint and send report content in the e-mail body; CSV/XLSX/PDF downloads are generated only after a user action.
- Privileged server access goes through admin.server.ts (service role) only after the caller was verified.
