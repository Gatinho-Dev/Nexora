import { DMSidebar } from "@/components/DMSidebar";
import { FriendsPanel } from "@/components/FriendsPanel";
import { SidebarPortal } from "@/components/SidebarPortal";
import { useOutletContext, useNavigate } from "react-router";
import { useState } from "react";
import type { AppOutletContext } from "@/lib/appOutletContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { useAppStore } from "@/store/useAppStore";
import { trpc } from "@/providers/trpc";
import { Avatar } from "@/components/Avatar";
import { cn } from "@/lib/utils";
import {
  AlertCircle,
  BellOff,
  Inbox,
  MessageSquarePlus,
  Pin,
  Search,
  Users,
} from "lucide-react";
import { NexoraAppIcon } from "@/components/NexoraBrand";
import { Button } from "@/components/ui/button";
import { NewMessageDialog } from "@/components/private/NewMessageDialog";
import { GroupAvatar } from "@/components/groups/GroupAvatar";
import { groupDisplayName } from "@/lib/groupDisplayName";
import { UnreadIndicator } from "@/components/private/UnreadIndicator";
import { DMConversationMenu } from "@/components/private/DMConversationMenu";
import {
  organizePrivateInbox,
  isConversationMutedAt,
  resolveConversationUnread,
} from "@/lib/privateInbox";

/**
 * Home: desktop mantém sidebar+friends; no celular vira uma tela de
 * conversas recentes com ações rápidas (buscar / amigos / grupo / comunidades).
 */
export function DMHome() {
  const { onOpenProfile } = useOutletContext<AppOutletContext>();
  const isMobile = useIsMobile();
  if (!isMobile) {
    return (
      <div className="flex flex-1 min-h-0">
        <SidebarPortal>
          <DMSidebar onOpenProfile={onOpenProfile} />
        </SidebarPortal>
        <FriendsPanel onOpenProfile={onOpenProfile} />
      </div>
    );
  }
  return (
    <>
      <SidebarPortal><DMSidebar onOpenProfile={onOpenProfile} /></SidebarPortal>
      <MobileHome onOpenProfile={onOpenProfile} />
    </>
  );
}

function MobileHome({
  onOpenProfile,
}: {
  onOpenProfile?: (userId: number) => void;
}) {
  const navigate = useNavigate();
  const setQuickSwitcher = useAppStore(s => s.setQuickSwitcherOpen);
  const conversations = trpc.dm.list.useQuery();
  const friends = trpc.friend.list.useQuery();
  const me = trpc.auth.me.useQuery().data;
  const unreadConversations = useAppStore(s => s.unreadConversations);
  const [newMessageOpen, setNewMessageOpen] = useState(false);
  const [renderedAt] = useState(() => Date.now());
  const acceptedFriendIds = new Set(
    (friends.data ?? [])
      .filter(friend => friend.status === "ACCEPTED")
      .map(friend => friend.user.id)
  );

  const { pinned, recent, requests } = organizePrivateInbox(
    conversations.data ?? []
  );
  const inbox = [...pinned, ...recent];
  const failed = conversations.isError && !conversations.data;

  return (
    <main className="flex min-h-0 flex-1 flex-col bg-chat text-foreground">
      <header className="shrink-0 border-b border-border px-4 pb-3 pt-4">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold tracking-tight">Mensagens</h1>
          <Button
            className="min-h-11 rounded-xl px-3"
            onClick={() => setNewMessageOpen(true)}
          >
            <MessageSquarePlus aria-hidden /> Nova conversa
          </Button>
        </div>
        <button
          type="button"
          className="mt-4 flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-border bg-panel px-3 text-sm text-muted2 hover:bg-hov focus-visible:ring-2 focus-visible:ring-ring"
          onClick={() => setQuickSwitcher(true)}
        >
          <Search className="size-4" aria-hidden /> Buscar no Nexora
        </button>
        <nav aria-label="Mensagens diretas" className="mt-1.5 flex gap-1">
          <Button
            variant="ghost"
            className="min-h-11 text-muted2"
            onClick={() => navigate("/channels/@me/friends")}
          >
            <Users aria-hidden /> Amigos
          </Button>
          <Button
            variant="ghost"
            className="min-h-11 text-muted2"
            onClick={() => navigate("/channels/@me/requests")}
          >
            <Inbox aria-hidden /> Solicitações
            {requests.length > 0 && (
              <span className="rounded-full bg-primary/10 px-2 text-xs font-bold text-primary">
                {requests.length}
              </span>
            )}
          </Button>
        </nav>
      </header>
      <ul
        aria-label="Conversas"
        aria-busy={conversations.isLoading}
        className="min-h-0 flex-1 overflow-y-auto px-2 py-2"
      >
        {conversations.isLoading && (
          <>
            {[1, 2, 3, 4, 5].map(i => (
              <li
                key={i}
                className="flex items-center gap-3 px-3 py-2.5 motion-safe:animate-pulse select-none"
              >
                <div className="h-12 w-12 shrink-0 rounded-full bg-act" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-3.5 w-32 rounded bg-act" />
                  <div className="h-3 w-3/4 rounded bg-hov" />
                </div>
              </li>
            ))}
          </>
        )}
        {failed && (
          <li className="px-6 py-12 text-center" role="alert">
            <AlertCircle className="mx-auto size-6 text-muted2" aria-hidden />
            <p className="mb-3 mt-2 text-sm font-semibold">
              Não foi possível carregar suas conversas.
            </p>
            <Button
              variant="outline"
              disabled={conversations.isFetching}
              onClick={() => void conversations.refetch()}
            >
              Tentar novamente
            </Button>
          </li>
        )}
        {inbox.length === 0 && !failed && !conversations.isLoading && (
          <li className="flex flex-col items-center gap-3 py-16 text-center">
            <NexoraAppIcon className="h-12 w-12 opacity-40" />
            <p className="text-sm font-semibold">Nenhuma conversa ainda</p>
            <p className="max-w-[240px] text-xs text-muted2">
              Toque em “Nova conversa” para enviar uma mensagem a um amigo ou
              criar um grupo.
            </p>
          </li>
        )}
        {inbox.map(conv => {
          const isGroup = conv.isGroup === true;
          const other = conv.otherUser;
          const unread = resolveConversationUnread(
            unreadConversations[conv.id],
            conv.unreadCount
          );
          const last = conv.lastMessage;
          const time = last ? formatTime(last.createdAt) : "";
          const isMuted = isConversationMutedAt(conv, renderedAt);
          const displayName = isGroup
            ? groupDisplayName(conv)
            : (conv.friendNickname ??
              other?.name ??
              other?.username ??
              "Conversa");
          const row = (
            <div
              className={cn(
                "relative flex min-h-[68px] w-full items-center rounded-xl pr-3 text-left transition-colors active:bg-hov",
                unread > 0 && "bg-primary/5"
              )}
            >
              <UnreadIndicator visible={unread > 0} className="self-stretch" />
              <button
                onClick={() => navigate(`/channels/@me/${conv.id}`)}
                aria-label={`${isGroup ? "Abrir grupo" : "Abrir conversa com"} ${displayName}${unread ? `, ${unread} ${unread === 1 ? "mensagem não lida" : "mensagens não lidas"}` : ""}`}
                className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-1 text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                {isGroup ? (
                  <GroupAvatar
                    users={conv.members}
                    src={conv.avatarUrl}
                    name={groupDisplayName(conv)}
                    size="md"
                  />
                ) : other?.id ? (
                  <Avatar
                    userId={other.id}
                    name={other.name ?? other.username}
                    src={other.avatar}
                    size="md"
                    showStatus
                    initialStatus={other.status}
                  />
                ) : (
                  <Avatar name="?" size="md" />
                )}
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "flex items-center gap-1.5 truncate text-sm",
                      unread > 0
                        ? "font-bold text-foreground"
                        : "font-semibold text-bodyx"
                    )}
                  >
                    {isGroup && (
                      <span title="Grupo" className="inline-flex">
                        <Users
                          className="h-3.5 w-3.5 shrink-0 text-faint"
                          aria-hidden
                        />
                      </span>
                    )}
                    <span className="truncate">{displayName}</span>
                    {isMuted && (
                      <BellOff
                        className="h-3 w-3 shrink-0 text-faint"
                        aria-label="Silenciada"
                      />
                    )}
                    {conv.pinnedAt && (
                      <Pin
                        className="h-3 w-3 shrink-0 text-primary"
                        aria-label="Fixada"
                      />
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted2">
                    {last
                      ? isGroup
                        ? `${last.authorId === me?.id ? "Você" : (conv.members.find(m => m.id === last.authorId)?.name ?? "Participante")}: ${last.content || "📎 Anexo"}`
                        : `${last.authorId === me?.id ? "Você: " : ""}${last.content || "📎 Anexo"}`
                      : isGroup
                        ? `${conv.memberCount ?? 0} participantes`
                        : "Nova conversa"}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1 pl-1">
                  {time && (
                    <span className="text-[10px] text-faint">{time}</span>
                  )}
                  {unread > 0 && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--mention-badge)] px-1.5 text-[11px] font-bold text-white">
                      {unread > 99 ? "99+" : unread}
                    </span>
                  )}
                </span>
              </button>
            </div>
          );
          return (
            <li key={conv.id}>
              <DMConversationMenu
                conversation={conv}
                mode="context"
                onOpenProfile={onOpenProfile}
                isFriend={!!other && acceptedFriendIds.has(other.id)}
              >
                {row}
              </DMConversationMenu>
            </li>
          );
        })}
      </ul>

      <NewMessageDialog
        open={newMessageOpen}
        onOpenChange={setNewMessageOpen}
      />
    </main>
  );
}

function formatTime(date: Date | string): string {
  const d = new Date(date);
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return "agora";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}min`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h`;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
