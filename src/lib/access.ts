export const ALLOWED_DOMAIN = "pharmedice.com.br";
/** Only this account may hold the Diretor profile; mirrored by public.director_email() in the database. */
export const DIRECTOR_EMAIL = "fabiola@pharmedice.com.br";

export type AppRole = "admin" | "gestao" | "alta_direcao" | "colaborador" | "analista" | "gerente" | "adm_ti";

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "ADM Plataforma",
  gestao: "Gestor",
  alta_direcao: "Diretor",
  colaborador: "Colaborador",
  analista: "Analista",
  gerente: "Gerente",
  adm_ti: "ADM TI",
};

export function isCorporateEmail(email?: string | null) {
  if (!email) return false;
  const parts = email.trim().toLowerCase().split("@");
  return parts.length === 2 && parts[1] === ALLOWED_DOMAIN;
}

/** The permission to open user management is checked separately. */
export function canManageUserTarget(actorRoles: AppRole[], targetRoles: AppRole[]) {
  return actorRoles.includes("alta_direcao") || !targetRoles.includes("alta_direcao");
}

export function canAssignUserRole(actorRoles: AppRole[], role: AppRole, targetEmail?: string | null) {
  return role !== "alta_direcao" || (actorRoles.includes("alta_direcao") && targetEmail?.trim().toLowerCase() === DIRECTOR_EMAIL);
}

export function canEditPermissionRole(actorRoles: AppRole[], targetRole: AppRole) {
  if (actorRoles.includes("alta_direcao")) return true;
  if (targetRole === "alta_direcao") return false;
  return !actorRoles.includes(targetRole); // The database refuses changes to the actor's own profile.
}

export type PermissionModule = "usuarios" | "acessos" | "ged_ver" | "ged_criar" | "ged_aprovar" | "ged_relatorios" | "ged_admin";

export const MODULES: { key: PermissionModule; label: string; description: string }[] = [
  { key: "ged_ver", label: "Documentos: consultar acervo", description: "Abre o MEDDOC e consulta os documentos autorizados." },
  { key: "ged_criar", label: "Documentos: cadastrar e revisar", description: "Cadastra documentos, envia arquivos e cria novas versões." },
  { key: "ged_aprovar", label: "Documentos: aprovar e assinar", description: "Executa etapas de aprovação e assinaturas quando designado." },
  { key: "ged_relatorios", label: "Documentos: relatórios e auditoria", description: "Consulta indicadores, conformidade e histórico autorizado." },
  { key: "ged_admin", label: "Documentos: administrar", description: "Administra categorias, modelos, grupos, acessos, retenção e configurações." },
  { key: "usuarios", label: "Usuários e perfis", description: "Edita nome, setor, situação e perfil dos usuários." },
  { key: "acessos", label: "Gestão de Acessos", description: "Abre e altera esta matriz de acessos por perfil." },
];

export const ROLE_ORDER: AppRole[] = ["alta_direcao", "admin", "gestao", "colaborador", "analista", "gerente", "adm_ti"];

export const MODULE_GROUPS = [
  { title: "Gestão de Documentos", modules: MODULES.filter((m) => m.key.startsWith("ged_")) },
  { title: "Administração", modules: MODULES.filter((m) => m.key === "usuarios" || m.key === "acessos") },
];

/** Permissões fixas (proteção contra bloqueio); o banco aplica a mesma regra. */
export const LOCKED: { role: AppRole; module: PermissionModule }[] = [
  { role: "admin", module: "usuarios" },
  { role: "admin", module: "acessos" },
  { role: "alta_direcao", module: "usuarios" },
  { role: "alta_direcao", module: "acessos" },
];
export const isLocked = (role: AppRole, module: PermissionModule) => LOCKED.some((l) => l.role === role && l.module === module);

/** Matriz padrão; espelha a carga inicial de role_permissions no banco. */
export function defaultAllowed(role: AppRole, module: PermissionModule): boolean {
  if (role === "admin" || role === "alta_direcao") return true;
  if (module === "usuarios" || module === "acessos" || module === "ged_admin") return false;
  if (module === "ged_ver" || module === "ged_aprovar") return true;
  return role === "gestao" || role === "gerente" || role === "analista";
}

export type PermissionRow = { role: AppRole; module: string; allowed: boolean };

/** Permissão efetiva: usa a matriz carregada; enquanto não houver, usa o padrão. */
export function can(roles: AppRole[], module: PermissionModule, rows?: PermissionRow[] | null): boolean {
  return roles.some((r) => {
    if (isLocked(r, module)) return true;
    const row = rows?.find((x) => x.role === r && x.module === module);
    return row ? row.allowed : defaultAllowed(r, module);
  });
}

/** Valida uma alteração antes de enviar ao banco (o banco aplica a mesma regra). */
export function permissionChangeError(_rows: PermissionRow[], role: AppRole, module: PermissionModule, allowed: boolean): string | null {
  if (!allowed && isLocked(role, module)) return `Esta permissão do ${ROLE_LABELS[role]} é fixa.`;
  return null;
}
