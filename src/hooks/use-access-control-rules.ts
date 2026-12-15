import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// External schema additions are typed locally; generated integrations stay untouched.
const client = supabase as unknown as {
  rpc(name: "access_control_rule_version"): PromiseLike<{ data: number | null; error: { message: string } | null }>;
};

export const accessControlRulesQuery = {
  queryKey: ["access-control-rule-version"],
  queryFn: async () => {
    const { data, error } = await client.rpc("access_control_rule_version");
    if (error) throw new Error(error.message);
    return data ?? 0;
  },
  retry: false,
  refetchOnWindowFocus: true,
};

export function useAccessControlRules(enabled: boolean, minimumVersion = 1) {
  const query = useQuery({ ...accessControlRulesQuery, enabled });
  return { ready: (query.data ?? 0) >= minimumVersion && !query.isError, pending: query.isPending };
}