import { supabase } from "@/integrations/supabase/client";
import { ALLOWED_DOMAIN } from "@/lib/access";

/** Google blocks its sign-in page inside frames (the editor preview), so open it in a new tab there. */
function inFrame() {
  try { return typeof window !== "undefined" && window.self !== window.top; } catch { return true; }
}

export async function signInWithGoogle(origin: string) {
  const framed = inFrame();
  const result = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: new URL("/", origin).href,
      queryParams: { hd: ALLOWED_DOMAIN, prompt: "select_account" },
      skipBrowserRedirect: framed,
    },
  });
  if (framed && result.data?.url) {
    const opened = window.open(result.data.url, "_blank", "noopener");
    if (!opened) return { ...result, error: new Error("O navegador bloqueou a nova aba de login. Libere pop-ups ou abra a pré-visualização em uma nova aba.") };
  }
  return result;
}
