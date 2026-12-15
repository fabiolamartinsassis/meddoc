import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { can, type AppRole, type PermissionModule, type PermissionRow } from "@/lib/access";

export const permissionsQuery = {
  queryKey: ["role_permissions"],
  queryFn: async () => {
    const { data, error } = await supabase.from("role_permissions").select("id, role, module, allowed");
    if (error) throw error;
    return data as (PermissionRow & { id: string })[];
  },
  refetchInterval: 30_000,
  refetchOnWindowFocus: true,
};

export function usePermissions() {
  const { roles } = useAuth();
  const { data } = useQuery({ ...permissionsQuery, enabled: roles.length > 0 });
  return { rows: data, can: (m: PermissionModule, r: AppRole[] = roles) => can(r, m, data) };
}
