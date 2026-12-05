import { useEffect, useState } from "react";
import { trpc } from "@/providers/trpc";
import { useAppStore } from "@/store/useAppStore";
import { useKeyboardOffset } from "@/hooks/useKeyboardOffset";
import { cn } from "@/lib/utils";
import { Users, Inbox, Home } from "lucide-react";
import { NexoraAppIcon } from "../NexoraBrand";

type TabId = "home" | "servers" | "notifications" | "you";

/**
 * Navegação inferior fixa (mobile): Início, Comunidades, Caixa e Você.
 * Blur + safe-area, alvos de 64px, feedback tátil e auto-ocultação
 * enquanto o teclado está aberto (para o composer respirar).
 */
export function BottomNav({
  activeTab,
  onTabChange,
}: {
  activeTab: TabId;
  onTabChange: (t: TabId) => void;
}) {
  const unreadConversations = useAppStore(s => s.unreadConversations);
  const unreadChannels = useAppStore(s => s.unreadChannels);
  const keyboardOffset = useKeyboardOffset(true);
  const keyboardOpen = keyboardOffset > 80;

  const dmUnread = Object.values(unreadConversations).reduce((a, b) => a + b, 0);
  const chUnread = Object.values(unreadChannels).reduce((a, b) => a + b, 0);


  const friends = trpc.friend.list.useQuery(undefined, {
    staleTime: 30_000,
  });
  const friendRequests =
    friends.data?.filter(
      f =>
        f.status === "PENDING" &&
        f.direction === "incoming"
    ).length ?? 0;
  const unreadNotifications = trpc.notification.unreadCount.useQuery(
    undefined,
    { refetchInterval: 60_000, staleTime: 30_000 }
  );
  const notifBadge = Math.max(
    unreadNotifications.data?.count ?? 0,
    friendRequests,
  );

  // Evita flicker quando o teclado abre/fecha rápido.
  const visuallyHidden = useVisuallyHidden(keyboardOpen);

  const items: { id: TabId; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "home", label: "Início", icon: <Home className="h-[22px] w-[22px]" />, badge: dmUnread },
    { id: "servers", label: "Comunidades", icon: <Users className="h-[22px] w-[22px]" />, badge: chUnread },
    { id: "notifications", label: "Caixa", icon: <Inbox className="h-[22px] w-[22px]" />, badge: notifBadge },
    { id: "you", label: "Você", icon: <NexoraAppIcon className="h-6 w-6" decorative /> },
  ];

  const handle = (id: TabId) => {
    try {
      navigator.vibrate?.(8);
    } catch {
      // sem haptics — segue o jogo
    }
    onTabChange(id);
  };

  return (
    <nav
      aria-label="Navegação principal"
      aria-hidden={visuallyHidden || undefined}
      className={cn(
        "nexora-bottom-blur fixed inset-x-0 bottom-0 z-40 md:hidden",
        "border-t border-border pb-[env(safe-area-inset-bottom)]",
        "transition-transform duration-200 ease-out",
        visuallyHidden && "translate-y-full",
      )}
    >
      <div className="grid grid-cols-4 px-1">
        {items.map(item => {
          const active = activeTab === item.id;
          const showBadge = (item.badge ?? 0) > 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handle(item.id)}
              aria-label={item.label + (showBadge ? `, ${item.badge} não lidas` : "")}
              aria-current={active ? "page" : undefined}
              tabIndex={visuallyHidden ? -1 : 0}
              className={cn(
                "relative flex min-h-[64px] flex-col items-center justify-center gap-1 pt-2 pb-1.5 text-[11px] font-semibold transition-colors select-none",
                "active:scale-95 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70",
                active ? "text-foreground" : "text-muted2 active:text-bodyx"
              )}
            >
              {active && (
                <span
                  aria-hidden
                  className="absolute top-1 h-1 w-8 rounded-full bg-primary"
                />
              )}
              <span className={cn(
                "relative flex h-8 w-12 items-center justify-center rounded-full transition-colors",
                active && "bg-primary/15 text-foreground",
              )}>
                {item.icon}
                {showBadge && (
                  <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white ring-2 ring-rail">
                    {(item.badge ?? 0) > 99 ? "99+" : item.badge}
                  </span>
                )}
              </span>
              <span className={cn("leading-none", active ? "text-foreground" : "")}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Esconde com pequeno atraso para não piscar junto do teclado. */
function useVisuallyHidden(keyboardOpen: boolean) {
  const [hidden, setHidden] = useState(keyboardOpen);
  const [prevKeyboardOpen, setPrevKeyboardOpen] = useState(keyboardOpen);
  // Ajuste durante a renderização (padrão React para sincronizar estado com
  // props): esconde na hora quando o teclado abre; o atraso de reexibição
  // continua num timeout com cleanup.
  if (prevKeyboardOpen !== keyboardOpen) {
    setPrevKeyboardOpen(keyboardOpen);
    if (keyboardOpen) setHidden(true);
  }
  useEffect(() => {
    if (!keyboardOpen && hidden) {
      const t = setTimeout(() => setHidden(false), 120);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [keyboardOpen, hidden]);
  return hidden;
}

/** Exposed tab type for AppLayout state. */
export type MobileTab = TabId;
