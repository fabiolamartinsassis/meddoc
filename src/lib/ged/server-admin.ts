import { createClient } from "@supabase/supabase-js";
import { externalSupabaseConnection } from "@/lib/external-supabase-auth";

/** Server-only privileged client for the external MEDGES backend. */
export function externalAdmin(secretKey: string) {
  return createClient(externalSupabaseConnection.url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: { fetch: (input, init) => {
      const headers = new Headers(input instanceof Request ? input.headers : undefined);
      if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
      if (secretKey.startsWith("sb_") && headers.get("Authorization") === `Bearer ${secretKey}`) headers.delete("Authorization");
      headers.set("apikey", secretKey);
      return fetch(input, { ...init, headers });
    } },
  });
}
