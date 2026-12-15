import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { managedUsers } from "./users";

export const managedUsersQuery = queryOptions({
  queryKey: ["managed-users"],
  refetchInterval: 30_000,
  queryFn: async () => {
    const profiles = [], roles = [], registrations = [];
    for (let offset = 0; ; offset += 500) {
      const result = await supabase.from("profiles").select("id,email,full_name,active").order("id").range(offset, offset + 499);
      if (result.error) throw result.error;
      profiles.push(...result.data);
      if (result.data.length < 500) break;
    }
    for (let offset = 0; ; offset += 500) {
      const result = await supabase.from("user_roles").select("user_id,role").order("id").range(offset, offset + 499);
      if (result.error) throw result.error;
      roles.push(...result.data);
      if (result.data.length < 500) break;
    }
    for (let offset = 0; ; offset += 500) {
      const result = await supabase.from("medges_user_registrations").select("id,email,full_name,cargo,setor,role,active,revoked,linked_user_id").order("id").range(offset, offset + 499);
      if (result.error) throw result.error;
      registrations.push(...result.data);
      if (result.data.length < 500) break;
    }
    return managedUsers(profiles, roles, registrations);
  },
});