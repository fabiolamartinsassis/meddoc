import { describe, expect, it } from "vitest";
import { can, canAssignUserRole, canEditPermissionRole, canManageUserTarget, defaultAllowed, isCorporateEmail, permissionChangeError } from "@/lib/access";
import { canRemoveManagedUser, userFormError, type ManagedUser } from "@/lib/users";

describe("regras de acesso do MEDDOC", () => {
  it("aceita somente e-mails @pharmedice.com.br", () => {
    expect(isCorporateEmail("ana@pharmedice.com.br")).toBe(true);
    expect(isCorporateEmail("ana@gmail.com")).toBe(false);
    expect(isCorporateEmail("ana@pharmedice.com.br.evil.com")).toBe(false);
  });

  it("mantém usuários e acessos fixos para Diretor e ADM Plataforma", () => {
    const rows = [{ role: "admin" as const, module: "usuarios", allowed: false }];
    expect(can(["admin"], "usuarios", rows)).toBe(true);
    expect(can(["alta_direcao"], "acessos", [])).toBe(true);
    expect(permissionChangeError([], "admin", "acessos", false)).not.toBeNull();
  });

  it("aplica o padrão do acervo: todos consultam e aprovam; Gestor, Gerente e Analista cadastram", () => {
    expect(defaultAllowed("colaborador", "ged_ver")).toBe(true);
    expect(defaultAllowed("colaborador", "ged_aprovar")).toBe(true);
    expect(defaultAllowed("colaborador", "ged_criar")).toBe(false);
    expect(defaultAllowed("analista", "ged_criar")).toBe(true);
    expect(defaultAllowed("gestao", "ged_admin")).toBe(false);
    expect(defaultAllowed("admin", "ged_admin")).toBe(true);
  });

  it("reserva o perfil Diretor à conta da Diretora", () => {
    expect(canAssignUserRole(["admin"], "alta_direcao", "fabiola@pharmedice.com.br")).toBe(false);
    expect(canAssignUserRole(["alta_direcao"], "alta_direcao", "outro@pharmedice.com.br")).toBe(false);
    expect(userFormError({ email: "outro@pharmedice.com.br", full_name: "Outro", role: "alta_direcao" }, false)).toBe("Não é permitido atribuir Diretor.");
  });

  it("impede que alguém controle o Diretor ou altere o próprio perfil", () => {
    expect(canManageUserTarget(["admin"], ["alta_direcao"])).toBe(false);
    expect(canEditPermissionRole(["admin"], "admin")).toBe(false);
    expect(canEditPermissionRole(["admin"], "colaborador")).toBe(true);
    const self: ManagedUser = { id: "u1", registrationId: null, email: "ana@pharmedice.com.br", full_name: "Ana", cargo: "", setor: "", role: "admin", roles: ["admin"], active: true, pending: false };
    expect(canRemoveManagedUser(self, "u1", ["admin"])).toBe(false);
  });
});
