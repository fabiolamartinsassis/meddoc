// Login único pelo Portal Pharmédice: esta plataforma não tem login próprio.
// O portal pede ao MEDRHD um passe (Ed25519, 60 s) liberado pela matriz "Acessos do ecossistema";
// aqui o passe é conferido com a chave pública do MEDRHD e a sessão é aberta no banco desta plataforma.
// Arquivo igual em todas as plataformas; só muda PLATAFORMA_SSO.

export const PLATAFORMA_SSO = "MEDDOC";
export const URL_PORTAL = "https://portal.pharmedice.com.br";
export const URL_CHAVE_PORTAL = "https://medrhd.pharmedice.com.br/api/public/portal/chave";

export type PassePortal = {
  iss: "MEDRHD";
  aud: string;
  sub: string;
  iat: number;
  exp: number;
  jti: string;
};

const deB64url = (texto: string) => {
  const b = atob(texto.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((texto.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

/** Confere assinatura, emissor, plataforma de destino, validade e domínio. Devolve o passe ou null. */
export async function conferirPassePortal(
  token: string,
  chavePublica: { x?: string | undefined },
  plataforma = PLATAFORMA_SSO,
  agora = Math.floor(Date.now() / 1000),
): Promise<PassePortal | null> {
  const partes = token.split(".");
  if (partes.length !== 3 || !chavePublica.x) return null;
  try {
    const chave = await crypto.subtle.importKey(
      "raw",
      deB64url(chavePublica.x),
      { name: "Ed25519" },
      false,
      ["verify"],
    );
    const ok = await crypto.subtle.verify(
      { name: "Ed25519" },
      chave,
      deB64url(partes[2]!),
      new TextEncoder().encode(`${partes[0]}.${partes[1]}`),
    );
    if (!ok) return null;
    const passe = JSON.parse(new TextDecoder().decode(deB64url(partes[1]!))) as PassePortal;
    if (passe.iss !== "MEDRHD" || passe.aud !== plataforma.toUpperCase()) return null;
    if (typeof passe.exp !== "number" || passe.exp < agora || passe.iat > agora + 30) return null;
    if (!/^[^@\s]+@pharmedice\.com\.br$/.test(passe.sub ?? "")) return null;
    return passe;
  } catch {
    return null;
  }
}

/** Conta aberta pelo portal: a marca `portal_sso` só pode ser gravada pela chave de serviço. */
export function contaDoPortal(user: {
  email?: string | null;
  app_metadata?: Record<string, unknown> | null;
}) {
  return (
    user.app_metadata?.["portal_sso"] === true &&
    (user.email ?? "").toLowerCase().split("@")[1] === "pharmedice.com.br"
  );
}

/** Destino interno seguro depois da entrada (nunca outro site). */
export function destinoSeguro(destino: string | null | undefined, padrao: string) {
  return destino && destino.startsWith("/") && !destino.startsWith("//") && !destino.includes("\\")
    ? destino
    : padrao;
}
