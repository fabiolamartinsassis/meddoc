import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Archive, BarChart3, FilePlus2, FileSignature, FileStack, LayoutDashboard, Library, LogOut, PanelLeftClose, PanelLeftOpen, Settings, ShieldCheck, Tags, Users, type LucideIcon } from "lucide-react";
import { AuditoriaNavegacao } from "@/components/acessos/AuditoriaNavegacao";
import { NotificationBell } from "@/components/app/NotificationBell";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { ROLE_LABELS, type PermissionModule } from "@/lib/access";
import logo from "@/assets/pharmedice-logo.png.asset.json";

export const Route = createFileRoute("/_app")({ component: AppLayout });

// Most specific paths first: the first match decides which permission the page needs.
const PAGE_MODULE: [string, PermissionModule][] = [
  ["/usuarios", "usuarios"], ["/acessos", "acessos"],
  ["/documentos/categorias", "ged_admin"], ["/documentos/acessos", "ged_admin"], ["/documentos/configuracoes", "ged_admin"], ["/documentos/retencao", "ged_admin"],
  ["/documentos/relatorios", "ged_relatorios"], ["/documentos/novo", "ged_criar"], ["/documentos", "ged_ver"],
];

type NavItem = { to: "/documentos" | "/documentos/biblioteca" | "/documentos/novo" | "/documentos/workflows" | "/documentos/modelos" | "/documentos/categorias" | "/documentos/acessos" | "/documentos/relatorios" | "/documentos/retencao" | "/documentos/configuracoes" | "/usuarios" | "/acessos"; label: string; icon: LucideIcon; module: PermissionModule; exact?: boolean };
const NAV: { title: string; items: NavItem[] }[] = [
  { title: "Documentos", items: [
    { to: "/documentos", label: "Painel", icon: LayoutDashboard, module: "ged_ver", exact: true },
    { to: "/documentos/biblioteca", label: "Biblioteca", icon: Library, module: "ged_ver" },
    { to: "/documentos/novo", label: "Novo documento", icon: FilePlus2, module: "ged_criar" },
    { to: "/documentos/workflows", label: "Aprovações e assinaturas", icon: FileSignature, module: "ged_ver" },
    { to: "/documentos/modelos", label: "Modelos", icon: FileStack, module: "ged_ver" },
    { to: "/documentos/categorias", label: "Categorias e metadados", icon: Tags, module: "ged_admin" },
    { to: "/documentos/acessos", label: "Acessos do acervo", icon: ShieldCheck, module: "ged_admin" },
    { to: "/documentos/relatorios", label: "Relatórios e auditoria", icon: BarChart3, module: "ged_relatorios" },
    { to: "/documentos/retencao", label: "Retenção e descarte", icon: Archive, module: "ged_admin" },
    { to: "/documentos/configuracoes", label: "Configurações", icon: Settings, module: "ged_admin" },
  ] },
  { title: "Administração", items: [
    { to: "/usuarios", label: "Usuários e permissões", icon: Users, module: "usuarios" },
    { to: "/acessos", label: "Gestão de Acessos", icon: ShieldCheck, module: "acessos" },
  ] },
];

const linkCls = "flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
const activeCls = "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary hover:text-sidebar-primary-foreground";

function AppLayout() {
  const { user, roles, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const perms = usePermissions();
  const [collapsed, setCollapsed] = useState(false);
  const pathname = useRouterState({ select: (st) => st.location.pathname });

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/" });
  }, [loading, user, navigate]);

  if (loading || !user) {
    return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Carregando…</div>;
  }
  const can = (m: PermissionModule) => perms.can(m, roles);
  const pageModule = PAGE_MODULE.find(([path]) => pathname === path || pathname.startsWith(path + "/"))?.[1];
  const blocked = !!pageModule && !can(pageModule);
  const name = (user.user_metadata["full_name"] as string | undefined) || (user.user_metadata["name"] as string | undefined) || user.email?.split("@")[0] || "";
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className="flex min-h-screen">
      <aside className={`sticky top-0 z-30 flex h-screen shrink-0 flex-col bg-sidebar transition-[width] duration-200 ${collapsed ? "w-16 items-center px-2 py-4" : "w-64 p-4"}`}>
        <button type="button" onClick={() => setCollapsed((v) => !v)} aria-label={collapsed ? "Expandir menu" : "Recolher menu"} title={collapsed ? "Expandir menu" : "Recolher menu"}
          className="absolute right-0 top-7 z-40 grid size-8 translate-x-1/2 place-items-center rounded-full border border-sidebar-border bg-sidebar text-sidebar-accent-foreground shadow-md transition-colors hover:bg-sidebar-accent">
          <Toggle className="size-4" />
        </button>
        {collapsed ? (
          <>
            <NotificationBell userId={user.id} />
            <p className="mt-4 text-xs font-medium uppercase tracking-[0.3em] text-sidebar-primary-foreground/80 [writing-mode:vertical-rl]">MEDDOC</p>
          </>
        ) : (
          <div className="px-2 pt-2">
            <div className="flex items-start justify-between gap-2 pr-4">
              <img src={logo.url} alt="Pharmédice" width={1660} height={430} className="h-auto w-36" />
              <NotificationBell userId={user.id} />
            </div>
            <p className="-mt-1 pl-[30%] text-[11px] font-semibold uppercase tracking-[0.35em] text-brand-identifier">MEDDOC</p>
          </div>
        )}
        <nav aria-label="Menu principal" className={`flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto ${collapsed ? "mt-4 items-center" : "mt-6"}`}>
          {NAV.map((section) => {
            const items = section.items.filter((i) => can(i.module));
            if (!items.length) return null;
            return (
              <div key={section.title} className={collapsed ? "flex flex-col items-center gap-1 border-t border-sidebar-border pt-2 first:border-0 first:pt-0" : "mb-3 flex flex-col gap-1"}>
                {!collapsed && <p className="flex items-center gap-1.5 px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-sidebar-foreground/60"><span className="h-3 w-0.5 rounded-full bg-sidebar-primary" />{section.title}</p>}
                {items.map((i) => (
                  <Link key={i.to} to={i.to} {...(i.exact ? { activeOptions: { exact: true } } : {})} title={i.label} aria-label={i.label}
                    className={collapsed ? "grid size-10 place-items-center rounded-lg text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" : linkCls} activeProps={{ className: activeCls }}>
                    <i.icon className="size-4 shrink-0" />{!collapsed && i.label}
                  </Link>
                ))}
              </div>
            );
          })}
        </nav>
        {collapsed ? (
          <button type="button" onClick={signOut} aria-label="Sair" title="Sair" className="rounded-lg p-2 text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
            <LogOut className="size-5" />
          </button>
        ) : (
          <div className="shrink-0 border-t border-sidebar-border pt-4">
            <p className="truncate px-2 text-sm font-medium text-sidebar-accent-foreground">{name}</p>
            <p className="truncate px-2 text-xs text-sidebar-foreground/70">{user.email}</p>
            <p className="px-2 pt-0.5 text-xs text-sidebar-foreground/60">{roles.map((r) => ROLE_LABELS[r]).join(", ")}</p>
            <button type="button" onClick={signOut} className={`${linkCls} mt-2 w-full`}>
              <LogOut className="size-4" /> Sair
            </button>
            <p className="px-3 pt-1 text-[10px] text-sidebar-foreground/50">v{__APP_VERSION__}</p>
          </div>
        )}
      </aside>
      <main className="min-w-0 flex-1 p-6 sm:p-8">
        {blocked ? <p className="text-muted-foreground">Acesso restrito.</p> : <Outlet />}
        <AuditoriaNavegacao />
      </main>
    </div>
  );
}
