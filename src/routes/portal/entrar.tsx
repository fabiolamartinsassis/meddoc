import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { destinoSeguro, URL_PORTAL } from "@/lib/portal-sso";
import { entrarPeloPortal } from "@/lib/portal-sso.functions";

// Porta de entrada vinda do Portal Pharmédice: /portal/entrar?destino=/rota#passe=...
export const Route = createFileRoute("/portal/entrar")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Entrando pelo portal" }, { name: "robots", content: "noindex" }],
  }),
  component: EntrarPeloPortal,
});

function EntrarPeloPortal() {
  const entrar = useServerFn(entrarPeloPortal);
  const [erro, setErro] = useState("");
  useEffect(() => {
    let ativo = true;
    (async () => {
      const passe = new URLSearchParams(window.location.hash.slice(1)).get("passe") ?? "";
      const destino = destinoSeguro(
        new URLSearchParams(window.location.search).get("destino"),
        "/documentos",
      );
      // O passe sai da barra de endereço na hora.
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      const { data: atual } = await supabase.auth.getUser();
      if (!passe) {
        if (atual.user) window.location.replace(destino);
        else setErro("Abra esta plataforma pelo Portal Pharmédice.");
        return;
      }
      try {
        const { email, codigo } = await entrar({ data: { passe } });
        if (atual.user && atual.user.email?.toLowerCase() !== email) await supabase.auth.signOut();
        const { error } = await supabase.auth.verifyOtp({ token_hash: codigo, type: "magiclink" });
        if (error) throw error;
        if (ativo) window.location.replace(destino);
      } catch (e) {
        if (ativo)
          setErro(
            e instanceof Error && e.message ? e.message : "Não foi possível entrar pelo portal.",
          );
      }
    })();
    return () => {
      ativo = false;
    };
  }, [entrar]);
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        fontFamily: "system-ui, sans-serif",
        color: "#26364D",
      }}
    >
      <div style={{ textAlign: "center", maxWidth: 420, padding: 24 }}>
        {erro ? (
          <>
            <p style={{ marginBottom: 16 }}>{erro}</p>
            <a href={URL_PORTAL} target="_top" style={{ color: "#4E7FC6", fontWeight: 600 }}>
              Ir para o Portal Pharmédice
            </a>
          </>
        ) : (
          <p>Entrando pelo Portal Pharmédice…</p>
        )}
      </div>
    </main>
  );
}
