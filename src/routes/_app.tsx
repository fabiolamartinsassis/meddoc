import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  Archive,
  BarChart3,
  FilePlus2,
  FileSignature,
  FileStack,
  LayoutDashboard,
  Library,
  Settings,
  ShieldCheck,
  Tags,
  type LucideIcon,
} from "lucide-react";
import { BarraLateralPadrao } from "@/components/BarraLateralPadrao";
import { AuditoriaNavegacao } from "@/components/acessos/AuditoriaNavegacao";
import { NotificationBell } from "@/components/app/NotificationBell";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { ROLE_LABELS, type PermissionModule } from "@/lib/access";

export const Route = createFileRoute("/_app")({ component: AppLayout });

// Most specific paths first: the first match decides which permission the page needs.
const PAGE_MODULE: [string, PermissionModule][] = [
  ["/documentos/categorias", "ged_admin"],
  ["/documentos/acessos", "ged_admin"],
  ["/documentos/configuracoes", "ged_admin"],
  ["/documentos/retencao", "ged_admin"],
  ["/documentos/relatorios", "ged_relatorios"],
  ["/documentos/novo", "ged_criar"],
  ["/documentos", "ged_ver"],
];

type NavItem = {
  to:
    | "/documentos"
    | "/documentos/biblioteca"
    | "/documentos/novo"
    | "/documentos/workflows"
    | "/documentos/modelos"
    | "/documentos/categorias"
    | "/documentos/acessos"
    | "/documentos/relatorios"
    | "/documentos/retencao"
    | "/documentos/configuracoes";
  label: string;
  icon: LucideIcon;
  module: PermissionModule;
  exact?: boolean;
};
const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Documentos",
    items: [
      { to: "/documentos", label: "Painel", icon: LayoutDashboard, module: "ged_ver", exact: true },
      { to: "/documentos/biblioteca", label: "Biblioteca", icon: Library, module: "ged_ver" },
      { to: "/documentos/novo", label: "Novo documento", icon: FilePlus2, module: "ged_criar" },
      {
        to: "/documentos/workflows",
        label: "Aprovações e assinaturas",
        icon: FileSignature,
        module: "ged_ver",
      },
      { to: "/documentos/modelos", label: "Modelos", icon: FileStack, module: "ged_ver" },
      {
        to: "/documentos/categorias",
        label: "Categorias e metadados",
        icon: Tags,
        module: "ged_admin",
      },
      {
        to: "/documentos/acessos",
        label: "Acessos do acervo",
        icon: ShieldCheck,
        module: "ged_admin",
      },
      {
        to: "/documentos/relatorios",
        label: "Relatórios e auditoria",
        icon: BarChart3,
        module: "ged_relatorios",
      },
      {
        to: "/documentos/retencao",
        label: "Retenção e descarte",
        icon: Archive,
        module: "ged_admin",
      },
      {
        to: "/documentos/configuracoes",
        label: "Configurações",
        icon: Settings,
        module: "ged_admin",
      },
    ],
  },
];

function AppLayout() {
  const { user, roles, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const perms = usePermissions();
  const pathname = useRouterState({ select: (st) => st.location.pathname });

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/" });
  }, [loading, user, navigate]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Carregando…
      </div>
    );
  }
  const can = (m: PermissionModule) => perms.can(m, roles);
  const pageModule = PAGE_MODULE.find(
    ([path]) => pathname === path || pathname.startsWith(path + "/"),
  )?.[1];
  const blocked = !!pageModule && !can(pageModule);
  const name =
    (user.user_metadata["full_name"] as string | undefined) ||
    (user.user_metadata["name"] as string | undefined) ||
    user.email?.split("@")[0] ||
    "";
  const foto =
    (user.user_metadata["avatar_url"] as string | undefined) ||
    (user.user_metadata["picture"] as string | undefined);

  return (
    <div className="flex min-h-screen">
      <BarraLateralPadrao
        sigla="MEDDOC"
        nome="Documentos"
        inicio="/documentos"
        grupos={NAV.map((section) => ({
          titulo: section.title,
          itens: section.items
            .filter((i) => can(i.module))
            .map((i) => ({
              to: i.to,
              rotulo: i.label,
              icone: i.icon,
              ...(i.exact ? { exato: true } : {}),
            })),
        })).filter((g) => g.itens.length > 0)}
        usuario={{
          nome: name,
          email: user.email,
          perfil: roles.map((r) => ROLE_LABELS[r]).join(", "),
          foto: foto,
        }}
        onSair={signOut}
        versao={__APP_VERSION__}
        sino={<NotificationBell userId={user.id} />}
      />
      <main className="min-w-0 flex-1 p-6 sm:p-8">
        {blocked ? <p className="text-muted-foreground">Acesso restrito.</p> : <Outlet />}
        <AuditoriaNavegacao />
      </main>
    </div>
  );
}
