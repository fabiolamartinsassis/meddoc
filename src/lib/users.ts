import { canManageUserTarget, isCorporateEmail, ROLE_ORDER, type AppRole } from "./access";

export type UserRegistration = { id: string; email: string; full_name: string; cargo?: string; setor?: string; role: AppRole; active: boolean; revoked: boolean; linked_user_id: string | null };
export type ManagedUser = { id: string | null; registrationId: string | null; email: string; full_name: string; cargo: string; setor: string; role: AppRole; roles: AppRole[]; active: boolean; pending: boolean };
type Profile = { id: string; email: string; full_name: string | null; active: boolean };
type RoleRow = { user_id: string; role: AppRole };

export function managedUsers(profiles: Profile[], roles: RoleRow[], registrations: UserRegistration[]): ManagedUser[] {
  const normalize = (email: string) => email.trim().toLowerCase();
  const byEmail = new Map(registrations.map((r) => [normalize(r.email), r]));
  const existing = new Set(profiles.map((p) => normalize(p.email)));
  const users: ManagedUser[] = profiles.flatMap((p) => {
    const registration = byEmail.get(normalize(p.email));
    if (registration?.revoked) return [];
    const assigned = roles.filter((r) => r.user_id === p.id).map((r) => r.role);
    const role = ROLE_ORDER.find((r) => assigned.includes(r)) ?? "colaborador";
    return [{ id: p.id, registrationId: registration?.id ?? null, email: p.email, full_name: p.full_name ?? "", cargo: registration?.cargo ?? "", setor: registration?.setor ?? "", role, roles: assigned, active: p.active, pending: false }];
  });
  for (const r of registrations) {
    if (r.revoked || existing.has(normalize(r.email))) continue;
    users.push({ id: null, registrationId: r.id, email: r.email, full_name: r.full_name, cargo: r.cargo ?? "", setor: r.setor ?? "", role: r.role, roles: [r.role], active: r.active, pending: true });
  }
  return users.sort((a, b) => a.full_name.localeCompare(b.full_name, "pt-BR") || a.email.localeCompare(b.email));
}

export function filterManagedUsers(users: ManagedUser[], search: string) {
  const term = search.trim().toLocaleLowerCase("pt-BR");
  return users.filter((u) => `${u.full_name} ${u.email} ${u.setor} ${u.cargo}`.toLocaleLowerCase("pt-BR").includes(term));
}

export function canRemoveManagedUser(user: ManagedUser, actorId: string, actorRoles: AppRole[]) {
  return user.id !== actorId && user.email.trim().toLowerCase() !== "fabiola@pharmedice.com.br"
    && !user.roles.includes("alta_direcao") && canManageUserTarget(actorRoles, user.roles);
}

export function userFormError(input: { email: string; full_name: string; role: AppRole; setor?: string }, existingDirector: boolean) {
  if (!isCorporateEmail(input.email) || /\s/.test(input.email.trim())) return "Use um e-mail @pharmedice.com.br.";
  if (!input.full_name.trim() || input.full_name.trim().length > 120) return "Informe um nome com até 120 caracteres.";
  if ((input.setor ?? "").trim().length > 120) return "Informe um setor com até 120 caracteres.";
  if (input.role === "alta_direcao" && (!existingDirector || input.email.trim().toLowerCase() !== "fabiola@pharmedice.com.br")) return "Não é permitido atribuir Diretor.";
  return null;
}