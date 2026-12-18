import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import portalLogo from "@/assets/pharmedice-logo-portal.png.asset.json";
import accessPhoto from "@/assets/meddoc-gestao-documental.png.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Entrar — MEDDOC" },
      { name: "description", content: "Acesso à plataforma MEDDOC com e-mail corporativo." },
      { property: "og:title", content: "Entrar — MEDDOC" },
      { property: "og:description", content: "Acesso à plataforma MEDDOC com e-mail corporativo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const { user, loading, error } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user) navigate({ to: "/documentos" });
  }, [user, loading, navigate]);

  useEffect(() => {
    if (error) toast.error(error);
  }, [error]);

  return (
    <main className="login-page">
      <img
        className="login-photo"
        src={accessPhoto.url}
        alt=""
        width={1792}
        height={1008}
        fetchPriority="high"
      />
      <div className="login-shade" aria-hidden="true" />
      <div className="login-inner">
        <header className="login-header">
          <div className="marca-plataforma w-48 shrink-0">
            <img src={portalLogo.url} alt="Pharmédice" className="col-span-2 h-auto w-full" />
            <span className="marca-identificador col-start-2">MEDDOC</span>
          </div>
        </header>
        <div className="login-body">
          <section className="login-story">
            <h1>MEDDOC</h1>
            <p>
              Plataforma de Gestão de Documentos da Pharmédice
            </p>
          </section>
        </div>
        <footer className="login-footer">
          <span>
            © {__APP_VERSION__.slice(0, 4)} Pharmédice · MEDDOC
            <br />
            Versão {__APP_VERSION__} · Brasília
          </span>
        </footer>
      </div>
    </main>
  );
}
