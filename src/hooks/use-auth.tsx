import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { isCorporateEmail, type AppRole } from "@/lib/access";
import { useQueryClient } from "@tanstack/react-query";

type AuthState = {
  user: User | null;
  roles: AppRole[];
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let disposed = false;
    let revision = 0;
    let currentUser: User | null = null;
    const deny = async (message: string) => {
      currentUser = null;
      setError(message);
      setUser(null); setRoles([]); setLoading(false);
      qc.clear();
      await supabase.auth.signOut();
    };
    const handle = async (u: User | null) => {
      const request = ++revision;
      currentUser = u;
      if (u && !isCorporateEmail(u.email)) {
        await deny("Acesso permitido somente para e-mails corporativos @pharmedice.com.br.");
        return;
      }
      if (u) {
        const { data: allowed, error: accessError } = await supabase.rpc("is_corporate");
        if (disposed || request !== revision) return;
        if (accessError || allowed !== true) {
          await deny(accessError ? "Não foi possível validar seu acesso. Entre novamente." : "Seu usuário está inativo ou sem cadastro. Procure o administrador da plataforma.");
          return;
        }
        const { data, error: roleError } = await supabase.from("user_roles").select("role").eq("user_id", u.id);
        if (disposed || request !== revision) return;
        if (roleError) { await deny("Não foi possível validar seu perfil. Entre novamente."); return; }
        setError(null);
        setUser(u);
        setRoles((data ?? []).map((r) => r.role as AppRole));
      } else {
        setUser(null);
        setRoles([]);
        qc.clear();
      }
      setLoading(false);
    };
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setTimeout(() => handle(session?.user ?? null), 0);
    });
    supabase.auth.getUser().then(({ data }) => handle(data.user ?? null));
    const syncSession = () => {
      if (disposed) return;
      if (currentUser) {
        void handle(currentUser);
      } else {
        void supabase.auth.getUser().then(({ data }) => {
          if (!disposed && data.user) void handle(data.user);
        });
      }
    };
    const onVisibility = () => { if (document.visibilityState === "visible") syncSession(); };
    const timer = window.setInterval(syncSession, 30_000);
    window.addEventListener("focus", syncSession);
    window.addEventListener("storage", syncSession);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      revision++;
      sub.subscription.unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener("focus", syncSession);
      window.removeEventListener("storage", syncSession);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [qc]);

  return (
    <AuthContext.Provider
      value={{ user, roles, loading, error, signOut: async () => { await supabase.auth.signOut(); } }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
