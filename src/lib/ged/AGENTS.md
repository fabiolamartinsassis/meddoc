# Gestão de Documentos (GED)
- Tables use the ged_ prefix in db/medges-gestao-documentos.sql (external DB, run manually) and the private ged-documents bucket; existing MEDGES tables and generated integration files stay untouched.
- RLS is the enforcement boundary. Global ged_* permissions reuse MEDGES roles; category rules apply to users and groups. Approval also requires the designated active step responsible.
- Version files are immutable. Pending revisions never replace the published version; OCR and PDF watermarks operate on copies, never on original uploads.
- Sharing stores only token/password hashes, enforces expiry, revocation, download permission and five failed attempts per 15 minutes; public API responses are generic and no-store.
- Retention starts at publication. Disposal requires elapsed retention, eligibility, approval, confirmation and no legal hold; audit history is immutable.
- OCR is lazy browser-only work. Scheduled reports use an authenticated cron endpoint and send report content in the email body; CSV/XLSX/PDF downloads are generated only after a user action.
