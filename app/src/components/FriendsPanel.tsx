import { useId, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import {
  ArrowLeft,
  Ban,
  Check,
  MessageSquare,
  MoreHorizontal,
  Search,
  Undo2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { FriendDTO, RichPresenceActivityDTO } from "@contracts/types";
import { trpc } from "@/providers/trpc";
import { useAppStore } from "@/store/useAppStore";
import { Avatar } from "./Avatar";
import { RichPresenceInline } from "./profile/RichPresenceInline";
import { useActivitySummaries } from "@/hooks/useActivitySummaries";
import { usePrimaryActivity } from "@/hooks/usePrimaryActivity";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type Tab = "online" | "all" | "pending" | "blocked" | "add";

const tabs: { id: Tab; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "online", label: "Online" },
  { id: "pending", label: "Pendentes" },
  { id: "blocked", label: "Bloqueados" },
];

export function FriendsPanel({
  onOpenProfile,
}: {
  onOpenProfile?: (userId: number) => void;
}) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("all");
  const [search, setSearch] = useState("");
  const friends = trpc.friend.list.useQuery();
  const presence = useAppStore(state => state.presence);
  const refresh = () => friends.refetch();

  const accept = trpc.friend.accept.useMutation({
    onSuccess: refresh,
    onError: error => toast.error(error.message),
  });
  const decline = trpc.friend.decline.useMutation({
    onSuccess: refresh,
    onError: error => toast.error(error.message),
  });
  const cancel = trpc.friend.cancel.useMutation({
    onSuccess: refresh,
    onError: error => toast.error(error.message),
  });
  const remove = trpc.friend.remove.useMutation({
    onSuccess: () => {
      toast.success("Amizade removida.");
      void refresh();
    },
    onError: error => toast.error(error.message),
  });
  const block = trpc.friend.block.useMutation({
    onSuccess: () => {
      toast.success("Pessoa bloqueada.");
      void refresh();
    },
    onError: error => toast.error(error.message),
  });
  const unblock = trpc.friend.unblock.useMutation({
    onSuccess: refresh,
    onError: error => toast.error(error.message),
  });
  const openDm = trpc.dm.open.useMutation({
    onSuccess: conversation =>
      navigate(`/channels/@me/${conversation.conversationId}`),
    onError: error => toast.error(error.message),
  });

  const { accepted, pending, blocked } = useMemo(() => {
    const all = friends.data ?? [];
    return {
      accepted: all.filter(friend => friend.status === "ACCEPTED"),
      pending: all.filter(friend => friend.status === "PENDING"),
      blocked: all.filter(friend => friend.status === "BLOCKED"),
    };
  }, [friends.data]);
  const online = useMemo(
    () =>
      accepted.filter(friend => {
        const status = presence[friend.user.id] ?? friend.user.status;
        return status && status !== "offline" && status !== "invisible";
      }),
    [accepted, presence]
  );
  const acceptedIds = useMemo(
    () => accepted.map(friend => friend.user.id),
    [accepted]
  );
  const activitySummaries = useActivitySummaries(
    tab === "online" || tab === "all" ? acceptedIds : []
  );
  const incomingCount = pending.filter(
    friend => friend.direction === "incoming"
  ).length;

  const visibleFriends = useMemo(() => {
    const base =
      tab === "online"
        ? online
        : tab === "all"
          ? accepted
          : tab === "pending"
            ? pending
            : tab === "blocked"
              ? blocked
              : [];
    const query = search.trim().toLocaleLowerCase("pt-BR");
    if (!query) return base;
    return base.filter(friend => {
      const name = friend.user.name ?? "";
      const username = friend.user.username ?? "";
      return `${name} ${username}`.toLocaleLowerCase("pt-BR").includes(query);
    });
  }, [accepted, blocked, online, pending, search, tab]);

  const actionPending =
    accept.isPending ||
    decline.isPending ||
    cancel.isPending ||
    remove.isPending ||
    block.isPending ||
    unblock.isPending ||
    openDm.isPending;

  const removeFriend = (friend: FriendDTO) => {
    if (
      window.confirm(
        `Remover ${friend.user.name ?? friend.user.username} dos seus amigos?`
      )
    ) {
      remove.mutate({ userId: friend.user.id });
    }
  };
  const blockFriend = (friend: FriendDTO) => {
    if (
      window.confirm(
        `Bloquear ${friend.user.name ?? friend.user.username}? Essa pessoa não poderá conversar com você.`
      )
    ) {
      block.mutate({ userId: friend.user.id });
    }
  };

  return (
    <main className="flex min-w-0 flex-1 flex-col bg-chat text-foreground">
      <header className="shrink-0 border-b border-border bg-panel">
        <div className="mx-auto max-w-4xl px-4 pt-4 sm:px-8 sm:pt-7">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1">
              <Link
                to="/channels/@me"
                aria-label="Voltar para mensagens"
                className="-ml-2 grid size-11 place-items-center rounded-lg text-muted2 hover:bg-hov focus-visible:ring-2 focus-visible:ring-ring md:hidden"
              >
                <ArrowLeft className="size-5" aria-hidden />
              </Link>
              <span className="mr-2 hidden size-11 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary md:grid"><Users size={21} aria-hidden /></span>
              <h1 className="text-2xl font-bold tracking-tight">Amigos</h1>
            </div>
            <Button
              onClick={() => {
                setSearch("");
                setTab("add");
              }}
              aria-pressed={tab === "add"}
              className="min-h-11 rounded-xl px-3 sm:px-4"
            >
              <UserPlus aria-hidden /> Adicionar amigo
            </Button>
          </div>
          <nav
            aria-label="Categorias de amigos"
            className="mt-3 flex gap-2 overflow-x-auto sm:gap-4"
          >
            {tabs.map(item => (
              <button
                key={item.id}
                type="button"
                aria-pressed={tab === item.id}
                onClick={() => {
                  setTab(item.id);
                  setSearch("");
                }}
                className={cn(
                  "flex min-h-11 shrink-0 items-center gap-1 border-b-2 px-1 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  tab === item.id
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted2 hover:text-foreground"
                )}
              >
                {item.label}
                {item.id === "pending" && incomingCount > 0 && (
                  <span className="rounded-full bg-primary/10 px-1.5 text-xs tabular-nums text-primary">
                    {incomingCount}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {tab === "add" ? (
        <AddFriend
          onDone={status => {
            setSearch("");
            setTab(status === "ACCEPTED" ? "all" : "pending");
            void refresh();
          }}
        />
      ) : (
        <div className="flex min-h-0 flex-1">
          <section className="min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-7">
            <label className="relative mx-auto block max-w-[52rem]">
              <span className="sr-only">Buscar amigos</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted2"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Buscar por nome ou usuário"
                className="h-11 border-border bg-input pl-9 pr-9 text-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-muted2 hover:bg-hov hover:text-foreground"
                  aria-label="Limpar busca"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>

            <div className="mx-auto mt-5 max-w-[52rem]">
              <p className="mb-2 text-sm font-semibold text-muted2">
                {search.trim()
                  ? "Resultados"
                  : tabs.find(item => item.id === tab)?.label}
                {friends.data && (
                  <span className="ml-2 font-normal tabular-nums">
                    {visibleFriends.length}
                  </span>
                )}
              </p>

              {friends.isLoading ? (
                <FriendListSkeleton />
              ) : friends.isError && !friends.data ? (
                <EmptyFriends
                  title="Não foi possível carregar seus amigos"
                  description="Confira a conexão e tente novamente."
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => friends.refetch()}
                    >
                      Tentar novamente
                    </Button>
                  }
                />
              ) : visibleFriends.length === 0 ? (
                <EmptyFriends
                  title={
                    search.trim() ? "Nenhum resultado" : emptyCopy(tab).title
                  }
                  description={
                    search.trim()
                      ? `Nenhum amigo corresponde a “${search}”.`
                      : emptyCopy(tab).description
                  }
                />
              ) : (
                <div className="divide-y divide-border/70 border-t border-border/70">
                  {visibleFriends.map(friend => (
                    <FriendRow
                      key={friend.friendshipId}
                      friend={friend}
                      initialActivity={
                        activitySummaries[friend.user.id] ?? null
                      }
                      pending={actionPending}
                      onOpenProfile={onOpenProfile}
                      onMessage={() =>
                        openDm.mutate({ userId: friend.user.id })
                      }
                      onAccept={() =>
                        accept.mutate({ friendshipId: friend.friendshipId })
                      }
                      onDecline={() =>
                        decline.mutate({ friendshipId: friend.friendshipId })
                      }
                      onCancel={() =>
                        cancel.mutate({ friendshipId: friend.friendshipId })
                      }
                      onRemove={() => removeFriend(friend)}
                      onBlock={() => blockFriend(friend)}
                      onUnblock={() =>
                        unblock.mutate({ userId: friend.user.id })
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

function FriendRow({
  friend,
  initialActivity,
  pending,
  onOpenProfile,
  onMessage,
  onAccept,
  onDecline,
  onCancel,
  onRemove,
  onBlock,
  onUnblock,
}: {
  friend: FriendDTO;
  initialActivity?: RichPresenceActivityDTO | null;
  pending: boolean;
  onOpenProfile?: (userId: number) => void;
  onMessage: () => void;
  onAccept: () => void;
  onDecline: () => void;
  onCancel: () => void;
  onRemove: () => void;
  onBlock: () => void;
  onUnblock: () => void;
}) {
  const displayName = friend.user.name ?? friend.user.username ?? "Usuário";
  const activity = usePrimaryActivity(friend.user.id, initialActivity);
  return (
    <article className="group flex min-h-[64px] items-center gap-3 px-2 py-2.5 transition-colors hover:bg-hov/70 sm:px-3">
      <button
        type="button"
        onClick={() => onOpenProfile?.(friend.user.id)}
        className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Ver perfil de ${displayName}`}
      >
        <Avatar
          userId={friend.user.id}
          name={displayName}
          src={friend.user.avatar}
          size="md"
          showStatus
          initialStatus={friend.user.status}
        />
      </button>
      <button
        type="button"
        onClick={() => onOpenProfile?.(friend.user.id)}
        className="min-w-0 flex-1 text-left focus-visible:outline-none"
      >
        <span className="block truncate text-sm font-semibold text-foreground">
          {displayName}
        </span>
        <span className="block truncate text-xs text-muted2">
          @{friend.user.username}
          {friend.status === "PENDING"
            ? friend.direction === "incoming"
              ? " · pedido recebido"
              : " · pedido enviado"
            : ""}
        </span>
        {friend.status === "ACCEPTED" && activity && (
          <RichPresenceInline activity={activity} />
        )}
      </button>

      <div className="flex shrink-0 items-center gap-1">
        {friend.status === "ACCEPTED" && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onMessage}
            disabled={pending}
            className="rounded-full text-muted2 hover:bg-primary/10 hover:text-primary"
            title="Enviar mensagem"
            aria-label={`Enviar mensagem para ${displayName}`}
          >
            <MessageSquare className="h-4 w-4" />
          </Button>
        )}
        {friend.status === "PENDING" && friend.direction === "incoming" && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onAccept}
              disabled={pending}
              className="rounded-full text-primary hover:bg-primary/10"
              title="Aceitar pedido"
              aria-label={`Aceitar pedido de ${displayName}`}
            >
              <Check className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onDecline}
              disabled={pending}
              className="rounded-full text-muted2 hover:bg-destructive/10 hover:text-destructive"
              title="Recusar pedido"
              aria-label={`Recusar pedido de ${displayName}`}
            >
              <X className="h-4 w-4" />
            </Button>
          </>
        )}
        {friend.status === "PENDING" && friend.direction === "outgoing" && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCancel}
            disabled={pending}
            className="rounded-full text-muted2 hover:bg-destructive/10 hover:text-destructive"
            title="Cancelar pedido"
            aria-label={`Cancelar pedido para ${displayName}`}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
        {friend.status === "BLOCKED" ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onUnblock}
            disabled={pending}
            className="rounded-full text-muted2 hover:bg-hov hover:text-foreground"
            title="Desbloquear"
            aria-label={`Desbloquear ${displayName}`}
          >
            <Undo2 className="h-4 w-4" />
          </Button>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="rounded-full text-muted2 hover:bg-hov hover:text-foreground"
                aria-label={`Mais ações para ${displayName}`}
                title="Mais ações"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              <DropdownMenuItem
                onSelect={() => onOpenProfile?.(friend.user.id)}
              >
                <Users /> Ver perfil
              </DropdownMenuItem>
              {friend.status === "ACCEPTED" && (
                <>
                  <DropdownMenuItem onSelect={onMessage}>
                    <MessageSquare /> Enviar mensagem
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={onRemove}>
                    <UserMinus /> Remover amizade
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuItem variant="destructive" onSelect={onBlock}>
                <Ban /> Bloquear
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </article>
  );
}

function AddFriend({
  onDone,
}: {
  onDone: (status: "PENDING" | "ACCEPTED") => void;
}) {
  const inputId = useId();
  const [username, setUsername] = useState("");
  const sendRequest = trpc.friend.sendRequest.useMutation({
    onSuccess: result => {
      toast.success(
        result.status === "ACCEPTED"
          ? "Pedido aceito. Vocês agora são amigos."
          : "Pedido de amizade enviado."
      );
      setUsername("");
      onDone(result.status);
    },
    onError: error => toast.error(error.message),
  });

  return (
    <section className="flex-1 overflow-y-auto px-5 py-8 md:px-8">
      <div className="mx-auto max-w-[52rem]">
        <div className="flex items-start gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">
              Enviar pedido de amizade
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted2">
              Envie um pedido usando o nome de usuário exato da pessoa.
            </p>
          </div>
        </div>
        <form
          className="mt-7 rounded-xl border border-border bg-card p-4"
          onSubmit={event => {
            event.preventDefault();
            const value = username.trim();
            if (value && !sendRequest.isPending)
              sendRequest.mutate({ username: value });
          }}
        >
          <label
            htmlFor={inputId}
            className="text-xs font-semibold text-foreground"
          >
            Nome de usuário
          </label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <Input
              id={inputId}
              value={username}
              onChange={event => setUsername(event.target.value)}
              placeholder="nome.de.usuario"
              maxLength={32}
              autoFocus
              autoComplete="off"
              className="h-11 flex-1 border-border bg-input"
            />
            <Button
              type="submit"
              disabled={!username.trim() || sendRequest.isPending}
              className="h-11 bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary/90"
            >
              {sendRequest.isPending ? "Enviando..." : "Enviar pedido"}
            </Button>
          </div>
        </form>
      </div>
    </section>
  );
}

function FriendListSkeleton() {
  return (
    <div
      className="divide-y divide-border/70 border-t border-border/70"
      aria-label="Carregando amigos"
    >
      {Array.from({ length: 5 }).map((_, index) => (
        <div
          key={index}
          className="flex min-h-[64px] items-center gap-3 px-3 py-2.5"
        >
          <div className="h-10 w-10 animate-pulse rounded-full bg-act" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-32 animate-pulse rounded bg-act" />
            <div className="h-2.5 w-20 animate-pulse rounded bg-act/70" />
          </div>
          <div className="h-9 w-9 animate-pulse rounded-full bg-act" />
        </div>
      ))}
    </div>
  );
}

function EmptyFriends({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
        <Users className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-sm font-semibold text-foreground">{title}</h2>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted2">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function emptyCopy(tab: Tab) {
  if (tab === "online") {
    return {
      title: "Ninguém disponível agora",
      description: "Seus amigos aparecem aqui assim que entram na Nexora.",
    };
  }
  if (tab === "pending") {
    return {
      title: "Nenhum pedido pendente",
      description: "Pedidos enviados e recebidos serão organizados aqui.",
    };
  }
  if (tab === "blocked") {
    return {
      title: "Nenhuma pessoa bloqueada",
      description: "As pessoas que você bloquear aparecem nesta lista.",
    };
  }
  return {
    title: "Sua lista ainda está vazia",
    description: "Adicione amigos para começar novas conversas privadas.",
  };
}
