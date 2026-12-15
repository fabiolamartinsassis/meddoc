import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { gedAdmin } from "./admin.server";

export const prepareDocumentStorage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed, error: permissionError } = await context.supabase.rpc("has_permission", { _uid: context.userId, _module: "ged_admin" });
    if (permissionError || !allowed) return { ok: false, message: "Somente a administração documental pode preparar o armazenamento." };
    const admin = await gedAdmin();
    const { error } = await admin.storage.createBucket("ged-documents", { public: false, fileSizeLimit: "50MB" });
    if (error && !/already exists|duplicate/i.test(error.message)) return { ok: false, message: "Não foi possível preparar o armazenamento." };
    return { ok: true, message: "Armazenamento privado disponível. Os envios já podem ser realizados." };
  });
