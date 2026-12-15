import { useEffect } from "react";
import { useLocation } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { moduloDaPagina } from "@/lib/auditoria";

// Registra entrada e acesso a módulos; falha em silêncio até o script do banco ser instalado.
const rpc = async (p_action: string, p_module: string) => {
  try {
    const call = supabase.rpc as unknown as (this: typeof supabase, fn: string, args: Record<string, string>) => PromiseLike<unknown>;
    await call.call(supabase, "record_platform_activity", { p_action, p_module });
  } catch { /* ignorado */ }
};

export function AuditoriaNavegacao() {
  const path = useLocation({ select: (location) => location.pathname });
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!sessionStorage.getItem("medges-entrada")) { sessionStorage.setItem("medges-entrada", "1"); void rpc("entrada", "plataforma"); }
    const onLogout = () => { sessionStorage.removeItem("medges-entrada"); };
    const { data } = supabase.auth.onAuthStateChange((e) => { if (e === "SIGNED_OUT") onLogout(); });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    const modulo = moduloDaPagina(path);
    if (modulo) void rpc("acesso_modulo", modulo);
  }, [path]);
  return null;
}
