import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { conferirPassePortal, PLATAFORMA_SSO } from "./portal-sso";
import { chavePublicaDoPortal } from "./portal-chave.server";

const SEM_CHAVE = `Login único: cadastre nos Secrets do Lovable desta plataforma (${PLATAFORMA_SSO}) o segredo PORTAL_SSO_SERVICE_ROLE_KEY com a chave service_role do banco dela.`;

// Recebe o passe do portal, confere e devolve um código de uso único para abrir a sessão no navegador.
export const entrarPeloPortal = createServerFn({ method: "POST" })
  .inputValidator(z.object({ passe: z.string().min(20).max(4000) }))
  .handler(async ({ data }) => {
    let chave: Awaited<ReturnType<typeof chavePublicaDoPortal>>;
    try {
      chave = await chavePublicaDoPortal();
    } catch {
      throw new Error("Não foi possível validar a entrada pelo portal. Tente de novo.");
    }
    const passe = await conferirPassePortal(data.passe, chave);
    if (!passe)
      throw new Error(
        "Entrada pelo portal expirada ou inválida. Abra a plataforma de novo pelo portal.",
      );
    const { adminDaPlataforma, erroDeChave } = await import("./portal-admin.server");
    const admin = adminDaPlataforma();
    const criado = await admin.auth.admin.createUser({
      email: passe.sub,
      email_confirm: true,
      app_metadata: { portal_sso: true },
    });
    if (criado.error && !/already|exists|registered/i.test(criado.error.message)) {
      console.error("[portal-sso] createUser", criado.error.message);
      if (erroDeChave(criado.error.message)) throw new Error(SEM_CHAVE);
      throw new Error("Não foi possível abrir sua conta nesta plataforma.");
    }
    const link = await admin.auth.admin.generateLink({ type: "magiclink", email: passe.sub });
    if (link.error || !link.data.properties?.hashed_token) {
      console.error("[portal-sso] generateLink", link.error?.message);
      if (erroDeChave(link.error?.message)) throw new Error(SEM_CHAVE);
      throw new Error("Não foi possível abrir sua sessão nesta plataforma.");
    }
    const usuario = link.data.user;
    if (usuario && usuario.app_metadata?.["portal_sso"] !== true) {
      await admin.auth.admin.updateUserById(usuario.id, {
        app_metadata: { ...usuario.app_metadata, portal_sso: true },
      });
    }
    return { email: passe.sub, codigo: link.data.properties.hashed_token };
  });
