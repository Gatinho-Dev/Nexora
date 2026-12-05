import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function WorkspaceHeader({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="shrink-0 border-b border-border bg-panel px-4 py-5 sm:px-8 sm:py-7">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
          <Icon size={21} aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            {title}
          </h1>
          {description && (
            <p className="mt-1 text-sm leading-5 text-muted2">{description}</p>
          )}
        </div>
      </div>
      {children}
    </header>
  );
}

export function WorkspaceError({
  subject,
  retry,
}: {
  subject: string;
  retry: () => void;
}) {
  return (
    <div
      className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-xl border border-border bg-panel p-6 text-center"
      role="status"
    >
      <p className="text-sm font-semibold">
        Não foi possível carregar {subject}.
      </p>
      <Button variant="outline" onClick={retry}>
        Tentar novamente
      </Button>
    </div>
  );
}
