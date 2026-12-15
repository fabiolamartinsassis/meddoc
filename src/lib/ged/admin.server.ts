import type { SupabaseClient } from "@supabase/supabase-js";

/** Server-only privileged client; ged_ tables are typed locally, so the generated schema type is dropped. */
export async function gedAdmin(): Promise<SupabaseClient> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}
