import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const inputSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/), password: z.string().max(200).optional(), content: z.boolean().optional() });

export const Route = createFileRoute("/api/public/ged-share")({
  server: { handlers: { POST: async ({ request }) => {
    let input: z.infer<typeof inputSchema>;
    try { input = inputSchema.parse(await request.json()); }
    catch { return Response.json({ error: "Informe um link válido." }, { status: 400 }); }
    const secret = process.env["MEDGEST_SUPABASE_SERVICE_ROLE_KEY"];
    if (!secret) return Response.json({ error: "Compartilhamento temporariamente indisponível." }, { status: 503 });
    try {
      const { createHash } = await import("node:crypto");
      const hash = createHash("sha256").update(input.token).digest("hex");
      const { externalAdmin } = await import("@/lib/ged/server-admin");
      const admin = externalAdmin(secret);
      const { data, error } = await admin.rpc("ged_resolve_share", { _token_hash: hash, _password: input.password ?? "" });
      if (error) return Response.json({ error: "Link inválido, expirado ou senha incorreta." }, { status: 403, headers: { "Cache-Control": "no-store" } });
      const share = (data as { file_path: string; document_title: string; version_number: number; file_name: string; mime_type: string | null; expires_at: string; allow_download: boolean }[] | null)?.[0];
      if (!share) return Response.json({ error: "Link inválido, expirado ou senha incorreta." }, { status: 403, headers: { "Cache-Control": "no-store" } });
      if (input.content) {
        // O arquivo é entregue pelo próprio servidor após validar o link a cada pedido: revogar o link bloqueia o acesso imediatamente.
        const { data: file, error: fileError } = await admin.storage.from("ged-documents").download(share.file_path);
        if (fileError || !file) return Response.json({ error: "Não foi possível abrir o arquivo agora." }, { status: 502 });
        return new Response(file.stream(), { headers: { "Content-Type": share.mime_type || "application/octet-stream", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...(/html|xml|svg/i.test(share.mime_type ?? "") ? { "Content-Security-Policy": "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'" } : {}) } });
      }
      return Response.json({ title: share.document_title, version_number: share.version_number, file_name: share.file_name, mime_type: share.mime_type, expires_at: share.expires_at, allow_download: share.allow_download }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return Response.json({ error: "Não foi possível validar o compartilhamento." }, { status: 500 });
    }
  } } },
});
