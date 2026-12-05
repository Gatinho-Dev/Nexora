import { WorkspaceHeader, WorkspaceError } from "@/components/WorkspaceHeader";
import { useDeferredValue, useState } from "react";
import { useOutletContext } from "react-router";
import {
  Bookmark,
  Ellipsis,
  Folder,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/providers/trpc";
import { DMSidebar } from "@/components/DMSidebar";
import { SidebarPortal } from "@/components/SidebarPortal";
import { Avatar } from "@/components/Avatar";
import { MessageContent } from "@/components/chat/MessageContent";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AppOutletContext } from "@/lib/appOutletContext";
import { cn } from "@/lib/utils";

export function SavedMessagesPage() {
  const { onOpenProfile } = useOutletContext<AppOutletContext>();
  const utils = trpc.useUtils();
  const [folderId, setFolderId] = useState<number | null | undefined>(
    undefined
  );
  const [query, setQuery] = useState("");
  const [folderName, setFolderName] = useState("");
  const deferredQuery = useDeferredValue(query);
  const folders = trpc.advanced.messages.folders.useQuery();
  const saved = trpc.advanced.messages.saved.useQuery({
    folderId,
    query: deferredQuery,
  });
  const unsave = trpc.advanced.messages.unsave.useMutation({
    onSuccess: () => void utils.advanced.messages.saved.invalidate(),
    onError: error => toast.error(error.message),
  });
  const move = trpc.advanced.messages.save.useMutation({
    onSuccess: () => void utils.advanced.messages.saved.invalidate(),
    onError: error => toast.error(error.message),
  });
  const createFolder = trpc.advanced.messages.upsertFolder.useMutation({
    onSuccess: () => {
      setFolderName("");
      toast.success("Pasta criada.");
      void utils.advanced.messages.folders.invalidate();
    },
    onError: error => toast.error(error.message),
  });
  return (
    <div className="flex min-h-0 flex-1">
      <SidebarPortal>
        <DMSidebar onOpenProfile={onOpenProfile} />
      </SidebarPortal>
      <main className="flex min-w-0 flex-1 flex-col bg-chat text-foreground">
        <WorkspaceHeader
          icon={Bookmark}
          title="Mensagens salvas"
          description="Guarde trechos das conversas e organize-os em pastas."
        />
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <aside className="shrink-0 border-b border-border p-3 lg:w-52 lg:overflow-y-auto lg:border-b-0 lg:border-r">
            <div className="flex gap-2">
              <Input
                value={folderName}
                onChange={event => setFolderName(event.target.value)}
                maxLength={64}
                placeholder="Nova pasta"
                aria-label="Nome da pasta"
              />
              <Button
                size="icon"
                disabled={!folderName.trim() || createFolder.isPending}
                onClick={() =>
                  createFolder.mutate({
                    name: folderName.trim(),
                    color: "#7383ff",
                  })
                }
                aria-label="Criar pasta"
              >
                <Plus className="size-4" />
              </Button>
            </div>
            <nav
              className="mt-3 flex gap-1 overflow-x-auto lg:block lg:space-y-1"
              aria-label="Pastas de mensagens salvas"
            >
              <button
                type="button"
                onClick={() => setFolderId(undefined)}
                className={cn(
                  "min-h-10 shrink-0 rounded-lg px-3 text-left text-xs font-semibold lg:w-full",
                  folderId === undefined
                    ? "bg-primary/15 text-foreground"
                    : "text-muted2 hover:bg-hov"
                )}
              >
                Todas
              </button>
              <button
                type="button"
                onClick={() => setFolderId(null)}
                className={cn(
                  "min-h-10 shrink-0 rounded-lg px-3 text-left text-xs font-semibold lg:w-full",
                  folderId === null
                    ? "bg-primary/15 text-foreground"
                    : "text-muted2 hover:bg-hov"
                )}
              >
                Sem pasta
              </button>
              {folders.data?.map(folder => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setFolderId(folder.id)}
                  className={cn(
                    "flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-left text-xs font-semibold lg:w-full",
                    folderId === folder.id
                      ? "bg-primary/15 text-foreground"
                      : "text-muted2 hover:bg-hov"
                  )}
                >
                  <Folder
                    className="size-3.5"
                    style={{ color: folder.color }}
                  />{" "}
                  <span className="truncate">{folder.name}</span>
                </button>
              ))}
            </nav>
            {folders.isError && (
              <Button variant="ghost" onClick={() => void folders.refetch()}>
                Recarregar pastas
              </Button>
            )}
          </aside>
          <section className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="relative mb-4 max-w-xl">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <Input
                value={query}
                onChange={event => setQuery(event.target.value)}
                aria-label="Buscar no conteúdo salvo"
                maxLength={200}
                placeholder="Buscar no conteúdo salvo"
                className="pl-9"
              />
            </div>
            {saved.isLoading ? (
              <div className="grid min-h-64 place-items-center">
                <Loader2 className="size-6 animate-spin text-primary" />
              </div>
            ) : saved.isError ? (
              <WorkspaceError
                subject="as mensagens salvas"
                retry={() => void saved.refetch()}
              />
            ) : saved.data?.length ? (
              <div className="mx-auto max-w-3xl space-y-2">
                {saved.data.map(item => (
                  <article
                    key={item.id}
                    className="flex gap-3 rounded-2xl border border-border bg-sidebar p-4"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(item.message.authorId)}
                      className="h-fit rounded-full"
                    >
                      <Avatar
                        userId={item.message.authorId}
                        name={
                          item.message.author.name ??
                          item.message.author.username
                        }
                        src={item.message.author.avatar}
                        size="sm"
                      />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold">
                          {item.message.author.name ??
                            item.message.author.username}
                        </span>
                        <span className="text-[10px] text-faint">
                          {new Date(item.message.createdAt).toLocaleString(
                            "pt-BR"
                          )}
                        </span>
                      </div>
                      <div className="mt-1 text-sm leading-6 text-bodyx">
                        <MessageContent
                          content={item.message.tag === "removed" ? "Mensagem removida" : item.message.content || "Mensagem com anexo"}
                        />
                      </div>
                      {Boolean(folders.data?.length) && (
                        <select
                          aria-label="Mover mensagem para pasta"
                          value={item.folderId ?? ""}
                          disabled={move.isPending}
                          onChange={event =>
                            move.mutate({
                              messageId: item.message.id,
                              folderId: event.target.value
                                ? Number(event.target.value)
                                : null,
                            })
                          }
                          className="mt-2 max-w-full rounded-md border border-border bg-panel px-2 py-1 text-xs text-muted2"
                        >
                          <option value="">Sem pasta</option>
                          {folders.data?.map(folder => (
                            <option key={folder.id} value={folder.id}>
                              {folder.name}
                            </option>
                          ))}
                        </select>
                      )}
                      {item.tags?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {item.tags.map(tag => (
                            <span
                              key={tag}
                              className="rounded-full bg-hov px-2 py-0.5 text-[10px] text-muted2"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      disabled={unsave.isPending}
                      onClick={() =>
                        unsave.mutate({ messageId: item.message.id })
                      }
                      aria-label="Remover das mensagens salvas"
                      title="Remover"
                    >
                      <Trash2 className="size-4 text-red-400" />
                    </Button>
                  </article>
                ))}
              </div>
            ) : (
              <div className="mx-auto grid min-h-64 max-w-lg place-items-center py-8 text-center">
                {deferredQuery || folderId !== undefined ? (
                  <div>
                    <Search
                      className="mx-auto size-6 text-muted2"
                      aria-hidden
                    />
                    <h2 className="mt-3 font-bold">
                      Nenhuma mensagem encontrada
                    </h2>
                    <Button
                      variant="link"
                      onClick={() => {
                        setQuery("");
                        setFolderId(undefined);
                      }}
                    >
                      Ver todas as mensagens salvas
                    </Button>
                  </div>
                ) : (
                  <div>
                    <div
                      aria-hidden
                      className="relative mx-auto mb-6 w-48 rounded-xl border border-border bg-panel p-4 pb-6 text-left shadow-sm"
                    >
                      <div className="flex items-center gap-2">
                        <span className="size-6 rounded-full bg-primary/20" />
                        <span className="h-2 w-16 rounded-full bg-act" />
                        <Ellipsis className="ml-auto size-4 text-muted2" />
                      </div>
                      <div className="ml-8 mt-2 h-1.5 w-20 rounded-full bg-hov" />
                      <span className="absolute -bottom-3 right-2 flex items-center gap-1.5 rounded-lg border border-border bg-sidebar px-2.5 py-1.5 text-xs font-semibold shadow-sm">
                        <Bookmark className="size-3.5 text-primary" /> Salvar
                        mensagem
                      </span>
                    </div>
                    <h2 className="text-lg font-bold">
                      Sua primeira mensagem salva
                    </h2>
                    <p className="mx-auto mt-1 max-w-xs text-sm leading-5 text-muted2">
                      Abra o menu de uma mensagem e escolha “Salvar mensagem”
                      para encontrá-la aqui.
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
