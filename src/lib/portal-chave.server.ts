import { URL_CHAVE_PORTAL } from "./portal-sso";

// Chave pública do MEDRHD que confere os passes do Portal Pharmédice (cache de 5 min).
let chaveEmCache: { x?: string | undefined; ate: number } | null = null;

export async function chavePublicaDoPortal() {
  if (chaveEmCache && chaveEmCache.ate > Date.now()) return chaveEmCache;
  const resposta = await fetch(URL_CHAVE_PORTAL, { headers: { accept: "application/json" } });
  if (!resposta.ok) throw new Error("Chave do portal indisponível.");
  const corpo = (await resposta.json()) as { keys?: { x?: string | undefined }[] };
  chaveEmCache = { x: corpo.keys?.[0]?.x, ate: Date.now() + 5 * 60_000 };
  return chaveEmCache;
}
