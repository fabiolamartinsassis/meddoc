import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function NotificationBell({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: items = [] } = useQuery({
    queryKey: ["notifications", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return data;
    },
    refetchInterval: 60000,
  });
  useEffect(() => {
    const refresh = () => qc.invalidateQueries({ queryKey: ["notifications", userId] });
    window.addEventListener("focus", refresh);
    const channel = supabase.channel(`notifications-${userId}-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, refresh)
      .subscribe();
    return () => { window.removeEventListener("focus", refresh); void supabase.removeChannel(channel); };
  }, [qc, userId]);
  const unread = items.filter((n) => !n.read_at).length;
  const markAll = async () => {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
    qc.invalidateQueries({ queryKey: ["notifications", userId] });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Notificações" className="relative rounded-lg p-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
          <Bell className="size-5" />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">{unread > 9 ? "9+" : unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="right" className="w-96 max-w-[calc(100vw-2rem)] p-0">
        <div className="flex items-center justify-between border-b p-3">
          <p className="font-bold text-primary">Notificações</p>
          {unread > 0 && <Button size="sm" variant="ghost" onClick={markAll}>Marcar todas como lidas</Button>}
        </div>
        <ul className="max-h-96 divide-y overflow-y-auto">
          {items.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">Nenhuma notificação.</li>}
          {items.map((n) => (
            <li key={n.id} className={cn("p-3 text-sm", !n.read_at && "bg-accent")}>
              <p className="font-semibold">{n.title}</p>
              {n.body && <p className="text-muted-foreground">{n.body}</p>}
              <p className="mt-1 text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString("pt-BR")}</p>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
