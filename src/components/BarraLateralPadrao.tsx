import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { LogOut, PanelLeftClose, PanelLeftOpen, type LucideIcon } from "lucide-react";

/**
 * Barra lateral padrão do ecossistema Pharmédice (a mesma do Portal de plataformas):
 * símbolo e sigla da plataforma, sino de notificações, menu, pessoa logada (foto, nome,
 * login e perfil), Sair e versão, com botão para recolher/exibir. Cada plataforma só
 * informa o próprio menu e os dados da pessoa; o visual é igual em todas.
 */
export type ItemMenu = {
  to: string;
  rotulo: string;
  icone: LucideIcon;
  /** Ativo só na rota exata (use na página inicial). */
  exato?: boolean;
  contador?: number;
};

export type GrupoMenu = { titulo?: string; icone?: LucideIcon; itens: ItemMenu[] };

export type UsuarioBarra = {
  nome: string;
  email?: string | null | undefined;
  perfil?: string | null | undefined;
  foto?: string | null | undefined;
};

const SIMBOLO = "/simbolo-pharmedice.png";
/** Letra da marca "pharmédice" (Nunito, OFL), servida pela própria plataforma. */
const FONTE_MARCA =
  "@font-face{font-family:'Nunito Pharmedice';src:url(/fontes/nunito-latin-700.woff2) format('woff2');font-weight:700;font-display:swap}";
const MARCA = { fontFamily: "'Nunito Pharmedice', Nunito, ui-rounded, sans-serif", fontWeight: 700 } as const;
const RECOLHIDA_KEY = "barra-lateral:recolhida";

const itemBase =
  "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#C9D5EA] transition hover:bg-[#3D5377] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7DB7F0]";
const itemAtivo = "!bg-[#3D5377] !text-white font-medium";

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const primeira = partes[0]?.[0] ?? "";
  const ultima = partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? "") : "";
  return (primeira + ultima).toUpperCase() || "?";
}

export function BarraLateralPadrao({
  sigla,
  nome,
  grupos,
  usuario,
  onSair,
  versao,
  sino,
  extra,
  avatar,
  inicio = "/",
  recolhida: recolhidaControlada,
  aoAlternar,
  posicao = "sticky top-0 flex h-svh",
}: {
  sigla: string;
  nome: string;
  grupos: GrupoMenu[];
  usuario: UsuarioBarra;
  onSair: () => void;
  versao?: string | undefined;
  sino?: ReactNode;
  extra?: ReactNode;
  /** Foto já pronta da plataforma (quando ela resolve a foto por conta própria). */
  avatar?: ReactNode;
  inicio?: string;
  /** Para a plataforma que controla o recolhimento (ex.: para ajustar o espaço do conteúdo). */
  recolhida?: boolean;
  aoAlternar?: () => void;
  /** Classes de posição e exibição da barra (inclua `flex`); padrão: presa no topo, altura da tela. */
  posicao?: string;
}) {
  const [recolhidaLocal, setRecolhida] = useState(false);
  const recolhida = recolhidaControlada ?? recolhidaLocal;
  const [fotoFalhou, setFotoFalhou] = useState(false);

  useEffect(() => {
    if (recolhidaControlada === undefined) {
      setRecolhida(window.localStorage.getItem(RECOLHIDA_KEY) === "1");
    }
  }, [recolhidaControlada]);

  function alternar() {
    if (aoAlternar) return aoAlternar();
    setRecolhida((r) => {
      window.localStorage.setItem(RECOLHIDA_KEY, r ? "0" : "1");
      return !r;
    });
  }

  const foto = fotoFalhou ? null : usuario.foto;
  const dica = (texto: string) => (recolhida ? texto : undefined);

  return (
    <aside
      aria-label="Barra lateral"
      className={`${posicao} z-20 shrink-0 flex-col bg-[#26364D] text-[#E8EEF8] transition-[width] duration-200 motion-reduce:transition-none ${
        recolhida ? "w-[76px] px-2.5 py-5" : "w-64 px-4 py-5"
      }`}
    >
      <style>{FONTE_MARCA}</style>
      <button
        type="button"
        onClick={alternar}
        aria-label={recolhida ? "Expandir barra lateral" : "Recolher barra lateral"}
        title={recolhida ? "Expandir barra lateral" : "Recolher barra lateral"}
        className="absolute -right-3.5 top-6 z-40 grid size-7 place-items-center rounded-full border border-[#3D5377] bg-[#26364D] text-[#C9D5EA] shadow-md transition hover:bg-[#3D5377] hover:text-white"
      >
        {recolhida ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
      </button>

      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <img src={SIMBOLO} alt="" className="absolute -bottom-20 -left-16 w-56 opacity-[0.08]" />
      </div>

      <div className="relative flex flex-col items-start gap-1.5">
        {sino && (
          <div
            className={
              recolhida
                ? "order-2 mt-2 text-[#C9D5EA]"
                : "absolute -left-1 -top-1 text-[#C9D5EA] [&_button]:text-inherit"
            }
          >
            {sino}
          </div>
        )}
        <Link
          to={inicio as never}
          className="flex items-center gap-3"
          aria-label={`Pharmédice · ${sigla} · ${nome}`}
        >
          <img src={SIMBOLO} alt="" className={recolhida ? "w-10" : "w-12 shrink-0"} />
          {!recolhida && (
            <span className="flex min-w-0 flex-col">
              <span style={MARCA} className="text-[27px] leading-none text-[#E3D9CD]">
                pharmédice
              </span>
              <span className="mt-1.5 pl-0.5 text-xs font-semibold uppercase tracking-[0.3em] text-[#4E7FC6]">
                {sigla}
              </span>
            </span>
          )}
        </Link>
      </div>

      <nav
        aria-label="Módulos"
        className="relative -mx-1 mt-6 flex flex-1 flex-col gap-4 overflow-y-auto px-1"
      >
        {grupos.map((g, i) => {
          const Icone = g.icone;
          return (
            <div key={g.titulo ?? i} className="flex flex-col gap-1">
              {g.titulo && !recolhida && (
                <p className="flex items-center gap-2 px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7DB7F0]">
                  {Icone && <Icone aria-hidden className="size-3.5" />}
                  {g.titulo}
                </p>
              )}
              {g.titulo && recolhida && i > 0 && <hr className="mx-2 border-[#3A4B66]" />}
              {g.itens.map((item) => {
                const Icone = item.icone;
                return (
                  <Link
                    key={item.to}
                    to={item.to as never}
                    title={dica(item.rotulo)}
                    activeOptions={{ exact: !!item.exato }}
                    activeProps={{ className: itemAtivo, "aria-current": "page" }}
                    className={`${itemBase} ${recolhida ? "justify-center px-0" : ""}`}
                  >
                    <Icone aria-hidden className="size-[18px] shrink-0" />
                    {recolhida ? (
                      <span className="sr-only">{item.rotulo}</span>
                    ) : (
                      <span className="min-w-0 truncate">{item.rotulo}</span>
                    )}
                    {!!item.contador && (
                      <span
                        className={
                          recolhida
                            ? "absolute right-1.5 top-0.5 rounded-full bg-[#3E6FC0] px-1.5 text-[10px] font-semibold text-white"
                            : "ml-auto rounded-full bg-[#3E6FC0] px-2 py-0.5 text-[11px] font-semibold text-white"
                        }
                      >
                        {item.contador}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}
        {extra && !recolhida && <div className="px-1">{extra}</div>}
      </nav>

      <div className="relative mt-3 border-t border-[#3A4B66] pt-4">
        <div
          className={`flex min-w-0 items-center gap-3 ${recolhida ? "justify-center" : ""}`}
          title={dica([usuario.nome, usuario.perfil].filter(Boolean).join(" · "))}
        >
          {avatar ? (
            <span className={`${recolhida ? "size-10" : "size-12"} shrink-0`}>{avatar}</span>
          ) : foto ? (
            <img
              src={foto}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setFotoFalhou(true)}
              className={`${recolhida ? "size-10" : "size-12"} shrink-0 rounded-full object-cover ring-2 ring-[#C9D5EA]/70`}
            />
          ) : (
            <span
              aria-hidden
              className={`${recolhida ? "size-10 text-sm" : "size-12 text-base"} grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#4E7FC6] to-[#26364D] font-bold text-white ring-2 ring-[#C9D5EA]/70`}
            >
              {iniciais(usuario.nome)}
            </span>
          )}
          {!recolhida && (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold">{usuario.nome}</p>
              {usuario.email && (
                <p className="mt-0.5 truncate text-xs text-[#8FA3C4]">{usuario.email}</p>
              )}
              <p className="mt-1 text-xs text-[#7DB7F0]">{usuario.perfil || "Sem perfil"}</p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onSair}
          title={dica("Sair")}
          className={`${itemBase} mt-3 w-full ${recolhida ? "justify-center px-0" : ""}`}
        >
          <LogOut aria-hidden className="size-[18px] shrink-0" />
          {recolhida ? <span className="sr-only">Sair</span> : <span>Sair</span>}
        </button>
        {versao && !recolhida && (
          <p className="mt-2 px-1 text-[10.5px] tracking-wide text-[#6F84A8]">{versao}</p>
        )}
      </div>
    </aside>
  );
}
