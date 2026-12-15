import { createServerFn } from "@tanstack/react-start";
import { requireExternalSupabaseAuth } from "@/lib/external-supabase-auth";

export const prepareDocumentStorage = createServerFn({ method: "POST" })
  .middleware([requireExternalSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed, error: permissionError } = await context.supabase.rpc("has_permission", { _uid: context.userId, _module: "ged_admin" });
    if (permissionError || !allowed) return { ok: false, message: "Somente a administração documental pode preparar o armazenamento." };
    const secret = process.env["MEDGEST_SUPABASE_SERVICE_ROLE_KEY"];
    if (!secret) return { ok: false, message: "A chave administrativa do banco externo não está configurada." };
    const { externalAdmin } = await import("./server-admin");
    const admin = externalAdmin(secret);
    const { error } = await admin.storage.createBucket("ged-documents", { public: false, fileSizeLimit: "50MB" });
    if (error && !/already exists|duplicate/i.test(error.message)) return { ok: false, message: error.message };
    return { ok: true, message: "Armazenamento privado preparado. Os envios já podem ser realizados." };
  });
