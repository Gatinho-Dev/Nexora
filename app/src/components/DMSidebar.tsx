import { useActivitySummaries } from "@/hooks/useActivitySummaries";
import { useLocation, useNavigate, useParams } from "react-router";
import { useMemo, useState } from "react";
import {
  Bell,
  Bookmark,
  ChevronDown,
  FolderHeart,
  Library,
  Compass,
  Disc3,
  Inbox,
  Plus,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import type {
  RichPresenceActivityDTO,
} from "@contracts/types";
import { trpc } from "@/providers/trpc";
import { UserPanel } from "./UserPanel";
import { cn } from "@/lib/utils";
import { NewMessageDialog } from "./private/NewMessageDialog";
import { DMListItem } from "./private/DMListItem";
import { OfficialDMListItem } from "./private/OfficialDMListItem";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { organizePrivateInbox, buildPrivateInboxEntries, type PrivateInboxEntry } from "@/lib/privateInbox";
import { useAppStore } from "@/store/useAppStore";

export function DMSidebar({
  onOpenProfile,
}: {
  onOpenProfile?: (userId: number) => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams();
  const [newMessageOpen, setNewMessageOpen] = useState(false);
  const setQuickSwitcherOpen = useAppStore(state => state.setQuickSwitcherOpen);
  const activeConversationId = params.conversationId
    ? Number(params.conversationId)
    : null;
  const conversations = trpc.dm.list.useQuery(undefined, {
    placeholderData: previous => previous,
  });
  const friends = trpc.friend.list.useQuery(undefined, {
    placeholderData: previous => previous,
  });
  const authority = trpc.admin.authority.useQuery();
  // Só o comunicado mais recente é necessário para montar a prévia e ordenar a
  // conversa oficial; `unreadCount` vem na mesma resposta.
  const official = trpc.official.list.useQuery(
    { limit: 1 },
    { refetchInterval: 60_000, staleTime: 30_000 }
  );
  const acceptedFriendIds = useMemo(
    () =>
      new Set(
        (friends.data ?? [])
          .filter(friend => friend.status === "ACCEPTED")
          .map(friend => friend.user.id)
      ),
    [friends.data]
  );
  const { requests, spam } = organizePrivateInbox(conversations.data ?? []);
  const officialState = useMemo(() => {
    const latest = official.data?.items[0];
    return {
      activityAt: latest ? new Date(latest.publishedAt).getTime() : 0,
      unread: official.data?.unreadCount ?? 0,
      preview: latest?.title ?? "Mensagem oficial da Nexora",
    };
  }, [official.data]);
  const { pinned, recent } = buildPrivateInboxEntries(
    conversations.data ?? [],
    officialState
  );
  const directUserIds = useMemo(
    () => [
      ...new Set(
        (conversations.data ?? [])
          .filter(conversation => !conversation.isGroup)
          .flatMap(conversation =>
            conversation.otherUser ? [conversation.otherUser.id] : []
          )
      ),
    ],
    [conversations.data]
  );
  const activitySummaries = useActivitySummaries(directUserIds);
  const directMessageCount = pinned.length + recent.length;
  const officialActive = location.pathname === "/channels/@me/official";
  const friendsActive =
    location.pathname === "/channels/@me" ||
    location.pathname === "/channels/@me/friends";
  const libraryActive = [
    "/channels/@me/saved",
    "/channels/@me/search",
    "/channels/@me/favorites",
    "/channels/@me/threads",
    "/channels/@me/scheduled",
  ].includes(location.pathname);
  const requestsActive = location.pathname === "/channels/@me/requests";

  return (
    <aside
      aria-label="Navegação privada"
      className="flex h-full w-60 shrink-0 flex-col border-r border-border bg-sidebar select-none"
    >
      <div className="flex h-12 items-center border-b border-border px-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg bg-input px-3 text-left text-[11px] font-semibold text-muted2 shadow-sm transition-colors hover:bg-hov hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
              aria-label="Encontre ou comece uma conversa"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-faint" />
              <span className="truncate">Encontre ou comece uma conversa</span>
              <kbd className="ml-auto hidden rounded bg-black/10 px-1.5 py-0.5 text-[9px] text-faint dark:bg-white/5 xl:inline">
                Ctrl K
              </kbd>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60">
            <DropdownMenuItem onSelect={() => navigate("/channels/@me/friends")}>
              <Users className="h-4 w-4 text-faint" aria-hidden="true" />
              Amigos
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate("/channels/@me/requests")}>
              <Inbox className="h-4 w-4 text-faint" aria-hidden="true" />
              Solicitações de mensagens
              {requests.length + spam.length > 0 && (
                <span className="ml-auto flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--mention-badge)] px-1 text-[10px] font-bold text-white">
                  {requests.length + spam.length}
                </span>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate("/explore")}>
              <Compass className="h-4 w-4 text-faint" aria-hidden="true" />
              Explorar comunidades
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setQuickSwitcherOpen(true)}>
              <Search className="h-4 w-4 text-faint" aria-hidden="true" />
              Buscar conversas e pessoas
              <DropdownMenuShortcut>Ctrl K</DropdownMenuShortcut>
            </DropdownMenuItem>
            {authority.data?.canAccess && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/nexora-admin")}>
                  <ShieldCheck className="h-4 w-4 text-faint" aria-hidden="true" />
                  Painel Nexora
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <nav className="space-y-0.5 px-2 py-2" aria-label="Área privada">
        <PrivateNavItem
          icon={<Users />}
          label="Amigos"
          active={friendsActive}
          onClick={() => navigate("/channels/@me/friends")}
        />
        <PrivateNavItem
          icon={<Inbox />}
          label="Solicitações de mensagens"
          active={requestsActive}
          badge={requests.length + spam.length}
          onClick={() => navigate("/channels/@me/requests")}
        />
        <PrivateNavItem
          icon={<Disc3 />}
          label="Cider"
          active={location.pathname.startsWith("/cider")}
          onClick={() => navigate("/cider")}
        />
        {authority.data?.canAccess && (
          <PrivateNavItem
            icon={<ShieldCheck />}
            label="Painel Nexora"
            active={location.pathname === "/nexora-admin"}
            onClick={() => navigate("/nexora-admin")}
          />
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className={cn("flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-semibold hover:bg-hov hover:text-foreground", libraryActive ? "bg-act text-foreground" : "text-muted2")}>
              <Library size={18} aria-hidden /> Biblioteca <ChevronDown size={14} aria-hidden className="ml-auto text-faint" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuItem onSelect={() => navigate("/channels/@me/saved")}><Bookmark aria-hidden />Mensagens salvas</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate("/channels/@me/search")}><Search aria-hidden />Busca global</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate("/channels/@me/favorites")}><FolderHeart aria-hidden />Favoritos</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate("/channels/@me/threads")}><Bell aria-hidden />Threads seguidas</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate("/channels/@me/scheduled")}>Mensagens agendadas</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>

      <div className="flex min-h-0 flex-1 flex-col border-t border-border">
        <div className="flex h-9 shrink-0 items-center justify-between px-3.5 pt-1">
          <span className="text-[11px] font-semibold text-faint">
            Mensagens diretas
          </span>
          <button
            type="button"
            onClick={() => setNewMessageOpen(true)}
            className="flex h-7 w-7 items-center justify-center rounded-md text-muted2 transition-colors hover:bg-hov hover:text-foreground"
            aria-label="Nova mensagem"
            title="Nova mensagem"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div
          className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2"
          aria-label="Lista de mensagens diretas"
        >
          {conversations.isLoading && !conversations.data ? (
            <DMSidebarSkeleton />
          ) : conversations.isError ? (
            <div className="mx-2 mt-4 rounded-xl border border-border px-3 py-5 text-center">
              <p className="text-xs font-semibold text-bodyx">
                Falha ao carregar conversas
              </p>
              <button
                type="button"
                onClick={() => conversations.refetch()}
                className="mt-3 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-muted2 hover:bg-hov hover:text-foreground"
              >
                Tentar novamente
              </button>
            </div>
          ) : directMessageCount === 0 ? (
            <>
              {/* Mesmo sem nenhuma conversa, os comunicados oficiais continuam
                  visíveis — é por eles que o usuário acompanha a plataforma. */}
              <div className="pt-1">
                <OfficialDMListItem
                  active={officialActive}
                  unread={officialState.unread}
                  preview={officialState.preview}
                />
              </div>
              <div className="mx-2 mt-2 rounded-xl border border-dashed border-border px-3 py-5 text-center">
                <p className="text-xs font-semibold text-bodyx">
                  Nenhuma conversa ainda
                </p>
                <p className="mt-1 text-[11px] leading-4 text-muted2">
                  Inicie uma DM pelo botão acima ou crie um grupo com seus amigos.
                </p>
                <button
                  type="button"
                  onClick={() => setNewMessageOpen(true)}
                  className="mt-3 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary/90"
                >
                  Nova mensagem
                </button>
              </div>
            </>
          ) : (
            <>
              {pinned.length > 0 && (
                <ConversationGroup
                  label="Fixadas"
                  items={pinned}
                  activeConversationId={activeConversationId}
                  officialActive={officialActive}
                  acceptedFriendIds={acceptedFriendIds}
                  activitySummaries={activitySummaries}
                  onOpenProfile={onOpenProfile}
                />
              )}
              <ConversationGroup
                label={pinned.length > 0 ? "Recentes" : undefined}
                items={recent}
                activeConversationId={activeConversationId}
                officialActive={officialActive}
                acceptedFriendIds={acceptedFriendIds}
                activitySummaries={activitySummaries}
                onOpenProfile={onOpenProfile}
              />
            </>
          )}
        </div>
      </div>

      <UserPanel />
      <NewMessageDialog
        open={newMessageOpen}
        onOpenChange={setNewMessageOpen}
      />
    </aside>
  );
}

function ConversationGroup({
  label,
  items,
  activeConversationId,
  officialActive,
  acceptedFriendIds,
  activitySummaries,
  onOpenProfile,
}: {
  label?: string;
  items: PrivateInboxEntry[];
  activeConversationId: number | null;
  officialActive: boolean;
  acceptedFriendIds: Set<number>;
  activitySummaries?: Record<number, RichPresenceActivityDTO | null>;
  onOpenProfile?: (userId: number) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section aria-label={label ?? "Conversas"} className="mb-1">
      {label && (
        <p className="px-3 pb-1 pt-2 text-[10px] font-semibold text-faint">
          {label}
        </p>
      )}
      <div className="space-y-0.5">
        {items.map(entry => {
          // Comunicados oficiais compartilham a ordenação das DMs, mas não
          // aceitam pin, silêncio ou descarte.
          if (entry.kind === "official") {
            return (
              <OfficialDMListItem
                key="official-nexora"
                active={officialActive}
                unread={entry.unread}
                preview={entry.preview}
              />
            );
          }
          const conversation = entry.conversation;
          return (
            <DMListItem
              key={conversation.id}
              conversation={conversation}
              active={activeConversationId === conversation.id}
              isFriend={
                !!conversation.otherUser &&
                acceptedFriendIds.has(conversation.otherUser.id)
              }
              initialActivity={
                conversation.otherUser
                  ? activitySummaries?.[conversation.otherUser.id]
                  : null
              }
              onOpenProfile={onOpenProfile}
            />
          );
        })}
      </div>
    </section>
  );
}

function PrivateNavItem({
  icon,
  label,
  active,
  badge = 0,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-[13px] font-semibold transition-colors [&_svg]:h-4 [&_svg]:w-4",
        active
          ? "bg-act text-foreground"
          : "text-muted2 hover:bg-hov hover:text-bodyx"
      )}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge > 0 && <CountBadge count={badge} />}
    </button>
  );
}

function CountBadge({ count }: { count: number }) {
  return (
    <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--mention-badge)] px-1 text-[10px] font-bold text-white">
      {count > 99 ? "99+" : count}
    </span>
  );
}

function DMSidebarSkeleton() {
  return (
    <div className="space-y-1 px-1 py-1" aria-label="Carregando conversas">
      {[1, 2, 3, 4, 5, 6].map(item => (
        <div
          key={item}
          className="flex animate-pulse items-center gap-2.5 rounded-lg px-2 py-1.5"
        >
          <div className="h-8 w-8 rounded-full bg-white/[0.07]" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="h-2.5 w-2/3 rounded bg-white/[0.07]" />
            <div className="h-2 w-4/5 rounded bg-white/[0.045]" />
          </div>
        </div>
      ))}
    </div>
  );
}
