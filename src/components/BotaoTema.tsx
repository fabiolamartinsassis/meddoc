import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

/**
 * Botão de modo claro/escuro padrão das plataformas Pharmédice, no canto superior direito
 * (mesmo componente em todas). A escolha fica salva neste navegador. Dentro do Portal
 * Pharmédice a plataforma segue o modo do portal, e o botão aparece só no portal.
 */
type Tema = "claro" | "escuro";
const CHAVE = "pharmedice:tema";
const PORTAL = "https://portal.pharmedice.com.br";

function aplicar(tema: Tema) {
  document.documentElement.classList.toggle("dark", tema === "escuro");
}

export function BotaoTema() {
  const [tema, setTema] = useState<Tema>("claro");
  const [noPortal, setNoPortal] = useState(true);

  useEffect(() => {
    let dentro = true;
    try {
      dentro = window.self !== window.top;
    } catch {
      /* quadro de outro site: tratado como dentro do portal */
    }
    setNoPortal(dentro);
    if (!dentro) {
      let salvo: Tema = "claro";
      try {
        salvo = window.localStorage.getItem(CHAVE) === "escuro" ? "escuro" : "claro";
      } catch {
        /* sem armazenamento */
      }
      setTema(salvo);
      aplicar(salvo);
      return;
    }
    const aoReceber = (e: MessageEvent) => {
      if (e.origin !== PORTAL) return;
      const d = e.data as { tipo?: unknown; tema?: unknown } | null;
      if (d?.tipo === "pharmedice:tema" && (d.tema === "claro" || d.tema === "escuro")) {
        setTema(d.tema);
        aplicar(d.tema);
      }
    };
    window.addEventListener("message", aoReceber);
    window.parent.postMessage({ tipo: "pharmedice:tema?" }, PORTAL);
    return () => window.removeEventListener("message", aoReceber);
  }, []);

  if (noPortal) return null;
  const escuro = tema === "escuro";
  const rotulo = escuro ? "Mudar para modo claro" : "Mudar para modo escuro";
  function alternar() {
    const novo: Tema = escuro ? "claro" : "escuro";
    try {
      window.localStorage.setItem(CHAVE, novo);
    } catch {
      /* vale só nesta visita */
    }
    setTema(novo);
    aplicar(novo);
  }
  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={rotulo}
      title={rotulo}
      className="fixed right-3 top-3 z-50 grid size-9 place-items-center rounded-full border border-[#3A4B66] bg-[#26364D] text-[#C9D5EA] shadow-md transition hover:bg-[#3D5377] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7DB7F0]"
    >
      {escuro ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
    </button>
  );
}
