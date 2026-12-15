export const ACOES_AUDITORIA = {
  INSERT: "Inclusão", UPDATE: "Alteração", DELETE: "Exclusão",
  acesso_modulo: "Acesso ao módulo", entrada: "Entrada na plataforma", saida: "Saída da plataforma",
} as const;

/** Módulos da trilha: cada um agrupa as tabelas auditadas e as páginas correspondentes. */
export const MODULOS_AUDITORIA = [
  { key: "projetos", label: "Gestão de Projetos", tables: ["projects", "project_members", "project_tasks", "project_plan_items", "project_risks", "project_resources", "project_documents", "task_updates", "project_closures"], paths: ["/painel", "/projetos", "/relatorios", "/classificacoes", "/pessoas", "/minhas-tarefas", "/tarefas"] },
  { key: "documentos", label: "Gestão de Documentos", tables: [], paths: ["/documentos"] },
  { key: "administracao", label: "Administração", tables: ["role_permissions", "profiles", "user_roles"], paths: ["/usuarios", "/acessos"] },
] as const;
export type ModuloAuditoria = (typeof MODULOS_AUDITORIA)[number]["key"];

export function moduloDaPagina(path: string): ModuloAuditoria | null {
  return MODULOS_AUDITORIA.find((m) => m.paths.some((p) => path === p || path.startsWith(`${p}/`)))?.key ?? null;
}
export function tabelasDoModulo(key: string): string[] {
  const m = MODULOS_AUDITORIA.find((x) => x.key === key);
  return m ? [key, ...m.tables] : [key];
}
export function rotuloModulo(tableName: string): string {
  return MODULOS_AUDITORIA.find((m) => m.key === tableName || (m.tables as readonly string[]).includes(tableName))?.label ?? tableName;
}
export function intervaloAuditoria(inicio: string, fim: string) {
  if (inicio && fim && inicio > fim) throw new Error("A data final deve ser igual ou posterior à inicial");
  return {
    inicio: inicio ? new Date(`${inicio}T00:00:00-03:00`).toISOString() : null,
    fim: fim ? new Date(new Date(`${fim}T00:00:00-03:00`).getTime() + 86400000).toISOString() : null,
  };
}
