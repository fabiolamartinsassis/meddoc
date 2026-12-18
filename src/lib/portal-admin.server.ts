import { createClient } from "@supabase/supabase-js";

/**
 * Cliente com a chave de serviço do banco DESTA plataforma, só no servidor (login único).
 * O endereço vem do .env (VITE_SUPABASE_URL, o mesmo banco do navegador), não de
 * process.env.SUPABASE_URL: no ar o Lovable pode pôr ali outro backend.
 * Chave: PORTAL_SSO_SERVICE_ROLE_KEY (se cadastrada) ou a SUPABASE_SERVICE_ROLE_KEY do Lovable.
 */
export function adminDaPlataforma() {
  const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
  const chave =
    process.env["PORTAL_SSO_SERVICE_ROLE_KEY"] || process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !chave) throw new Error("Login único sem chave de serviço do banco.");
  return createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(input instanceof Request ? input.headers : undefined);
        if (init?.headers) new Headers(init.headers).forEach((v, k) => headers.set(k, v));
        // Chaves novas (sb_secret_...) não vão no Authorization.
        if (chave.startsWith("sb_") && headers.get("Authorization") === `Bearer ${chave}`)
          headers.delete("Authorization");
        headers.set("apikey", chave);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

/** Erro de chave de outro banco: mensagem que diz o que cadastrar. */
export function erroDeChave(mensagem: string | undefined) {
  return /invalid api key|invalid jwt|jwt|unauthorized|signature/i.test(mensagem ?? "");
}
