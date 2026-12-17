import { describe, expect, it } from "vitest";
import { conferirPassePortal, contaDoPortal, destinoSeguro, PLATAFORMA_SSO } from "./portal-sso";

const b64url = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
async function emitir(passe: object) {
  const par = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", par.publicKey);
  const enc = (o: object) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const corpo = `${enc({ alg: "EdDSA", typ: "JWT" })}.${enc(passe)}`;
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: "Ed25519" }, par.privateKey, new TextEncoder().encode(corpo)),
  );
  return { token: `${corpo}.${b64url(sig)}`, chave: { x: jwk.x } };
}
const agora = 1_800_000_000;
const base = {
  iss: "MEDRHD",
  aud: PLATAFORMA_SSO,
  sub: "ana@pharmedice.com.br",
  iat: agora,
  exp: agora + 60,
  jti: "x",
};

describe("login único pelo portal", () => {
  it("aceita passe válido do MEDRHD para esta plataforma", async () => {
    const { token, chave } = await emitir(base);
    expect((await conferirPassePortal(token, chave, PLATAFORMA_SSO, agora + 5))?.sub).toBe(
      "ana@pharmedice.com.br",
    );
  });
  it("recusa passe de outra plataforma, vencido, de outro domínio ou com outra chave", async () => {
    const { token, chave } = await emitir(base);
    expect(await conferirPassePortal(token, chave, "MEDXXX", agora)).toBeNull();
    expect(await conferirPassePortal(token, chave, PLATAFORMA_SSO, agora + 61)).toBeNull();
    const externo = await emitir({ ...base, sub: "ana@gmail.com" });
    expect(await conferirPassePortal(externo.token, externo.chave, PLATAFORMA_SSO, agora)).toBeNull();
    const outro = await emitir(base);
    expect(await conferirPassePortal(token, outro.chave, PLATAFORMA_SSO, agora)).toBeNull();
  });
  it("conta do portal só vale com a marca gravada pelo servidor e domínio da empresa", () => {
    expect(
      contaDoPortal({ email: "ana@pharmedice.com.br", app_metadata: { portal_sso: true } }),
    ).toBe(true);
    expect(contaDoPortal({ email: "ana@pharmedice.com.br", app_metadata: {} })).toBe(false);
    expect(contaDoPortal({ email: "ana@gmail.com", app_metadata: { portal_sso: true } })).toBe(
      false,
    );
  });
  it("destino depois da entrada nunca sai da plataforma", () => {
    expect(destinoSeguro("/pedidos", "/inicio")).toBe("/pedidos");
    expect(destinoSeguro("//evil.com", "/inicio")).toBe("/inicio");
    expect(destinoSeguro("https://evil.com", "/inicio")).toBe("/inicio");
    expect(destinoSeguro(null, "/inicio")).toBe("/inicio");
  });
});
