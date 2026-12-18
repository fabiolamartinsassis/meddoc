import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { LockKeyhole, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { URL_PORTAL } from "@/lib/portal-sso";
import { ALLOWED_DOMAIN } from "@/lib/access";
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
          <section className="signin-panel" aria-labelledby="signin-title">
            <div className="access-icon">
              <LockKeyhole size={21} strokeWidth={1.5} />
            </div>
            <h2 id="signin-title">Bem-vindo ao MEDDOC</h2>
            <p>
              O acesso é feito pelo Portal Pharmédice,
              <br />
              com a sua conta corporativa.
            </p>
            <a
              href={URL_PORTAL}
              target="_top"
              className="mt-[30px] inline-flex h-11 w-full items-center justify-center rounded-md border border-[#747775] bg-white px-3 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-[#F2F2F2]"
            >
              Entrar pelo Portal Pharmédice
            </a>
            {error && (
              <p role="alert" className="mt-4 text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="access-note">
              <ShieldCheck className="mt-0.5 shrink-0" size={17} />
              <span>
                Acesso exclusivo para contas
                <br />
                <span className="access-domain">@{ALLOWED_DOMAIN}</span>
                <br />
                Sua identidade é validada antes do acesso.
              </span>
            </div>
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
