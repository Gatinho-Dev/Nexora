import { WorkspaceError, WorkspaceHeader } from "@/components/WorkspaceHeader";
import { useState } from "react";
import { Link, useOutletContext } from "react-router";
import { FileSearch, Loader2, Search } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { DMSidebar } from "@/components/DMSidebar";
import { SidebarPortal } from "@/components/SidebarPortal";
import { Avatar } from "@/components/Avatar";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { Input } from "@/components/ui/input";
import type { AppOutletContext } from "@/lib/appOutletContext";

export function GlobalSearchPage() {
  const { onOpenProfile } = useOutletContext<AppOutletContext>();
  const [query, setQuery] = useState("");
  const deferred = useDebouncedValue(query.trim());
  const results = trpc.advanced.messages.search.useQuery(
    { query: deferred, limit: 30 },
    { enabled: deferred.length > 0 }
  );
  return (
    <div className="flex min-h-0 flex-1">
      <SidebarPortal>
        <DMSidebar onOpenProfile={onOpenProfile} />
      </SidebarPortal>
      <main className="flex min-w-0 flex-1 flex-col bg-chat text-foreground">
        <WorkspaceHeader icon={Search} title="Busca global">
          <div className="relative mt-3 max-w-3xl">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <Input
              value={query}
              onChange={event => setQuery(event.target.value)}
              autoFocus
              aria-label="Buscar mensagens"
              maxLength={500}
              placeholder="Pesquisar nas conversas"
              className="min-h-11 pl-9"
            />
          </div>
          <p className="mt-2 text-[10px] text-faint">
            Filtros disponíveis: from:, in:, server:, before:, after:, has: e
            mentions:
          </p>
        </WorkspaceHeader>
        <section className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {!deferred ? (
            <div className="grid min-h-72 place-items-center text-center">
              <div>
                <FileSearch className="mx-auto size-12 text-faint" />
                <p className="mt-3 text-sm font-bold">Busque uma mensagem</p>
                <p className="mt-1 max-w-sm text-xs leading-5 text-muted2">
                  Pesquise por uma palavra da conversa ou use um filtro, como
                  “has:link”, para encontrar links compartilhados.
                </p>
              </div>
            </div>
          ) : results.isLoading ? (
            <div className="grid min-h-72 place-items-center">
              <Loader2 className="size-6 animate-spin text-primary" />
            </div>
          ) : results.isError ? (
            <WorkspaceError
              subject="os resultados da busca"
              retry={() => void results.refetch()}
            />
          ) : results.data?.items.length ? (
            <div className="mx-auto max-w-4xl space-y-2">
              {results.data.items.map(item => (
                <Link
                  key={item.message.id}
                  to={
                    item.context.conversationId
                      ? `/channels/@me/${item.context.conversationId}?message=${item.message.id}`
                      : `/channels/${item.context.serverId}/${item.context.channelId}${item.message.threadId ? `/t/${item.message.threadId}` : ""}?message=${item.message.id}`
                  }
                  className="flex w-full gap-3 rounded-xl border border-border bg-panel p-4 text-left hover:bg-hov focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Avatar
                    userId={item.message.authorId}
                    name={
                      item.message.author.name ?? item.message.author.username
                    }
                    src={item.message.author.avatar}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold">
                        {item.message.author.name ??
                          item.message.author.username}
                      </span>
                      <span className="text-[10px] text-primary">
                        {item.context.channelName
                          ? `#${item.context.channelName}`
                          : "Mensagem direta"}
                      </span>
                      <span className="text-[10px] text-faint">
                        {new Date(item.message.createdAt).toLocaleString(
                          "pt-BR"
                        )}
                      </span>
                    </span>
                    <span className="mt-1 line-clamp-4 break-words text-sm leading-6 text-bodyx">
                      {item.message.content || "Mensagem com anexo"}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="grid min-h-72 place-items-center text-center">
              <div>
                <p className="text-sm font-bold">Nenhum resultado</p>
                <p className="mt-1 text-xs text-muted2">
                  Tente outros termos ou remova um filtro.
                </p>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
