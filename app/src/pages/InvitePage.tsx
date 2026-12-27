import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Users } from "lucide-react";
import { Seo } from "@/lib/seo";
import { loginPathWithRedirect } from "@/lib/safeRedirect";
import { PartnerBadge } from "@/components/server/PartnerBadge";

export function InvitePage() {
  const params = useParams();
  const navigate = useNavigate();
  const code = params.code ?? "";
  const { user, isLoading: authLoading } = useAuth();
  const [acceptedRules, setAcceptedRules] = useState(false);

  const info = trpc.server.getInviteInfo.useQuery(
    { code },
    { enabled: !!code && !!user, retry: false }
  );

  const infoError = info.error;
  const byVanity = trpc.server.byVanity.useQuery(
    { slug: code },
    { enabled: !!code && !!user && !!infoError, retry: false }
  );

  // Vanity link: entra direto no servidor apontado pelo slug.
  useEffect(() => {
    if (byVanity.data && user) {
      toast.success(`Você entrou em ${byVanity.data.name}!`);
      navigate(`/channels/${byVanity.data.serverId}/first`);
    }
  }, [byVanity.data, user, navigate]);

  const join = trpc.server.joinByCode.useMutation({
    onSuccess: ({ serverId }) => {
      toast.success("Você entrou no servidor!");
      navigate(`/channels/${serverId}/first`);
    },
    onError: e => toast.error(e.message),
  });

  useEffect(() => {
    if (!authLoading && !user) {
      navigate(loginPathWithRedirect(`/invite/${code}`), { replace: true });
    }
  }, [authLoading, user, navigate, code]);

  if (authLoading || !user) {
    return (
      <div className="flex h-[100dvh] items-center justify-center bg-[var(--chat-bg)]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <main className="flex h-[100dvh] items-center justify-center bg-chat p-4 text-foreground">
      <Seo noindex canonicalPath="/invite" />
      <Card className="w-full max-w-sm border-border bg-sidebar text-center text-foreground shadow-[0_24px_64px_rgba(0,0,0,0.34)]">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-[20px] bg-[#5865F2] text-2xl font-bold text-white">
            {info.data?.server.name?.slice(0, 2).toUpperCase() ?? "?"}
          </div>
          <CardTitle>
            {info.isLoading
              ? "Carregando convite..."
              : info.error
                ? "Convite inválido"
                : `Entrar em ${info.data?.server.name}`}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {info.isLoading ? (
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
          ) : info.error ? (
            <>
              <p className="text-sm text-muted-foreground">
                {info.error.message ?? "Este convite expirou ou não existe."}
              </p>
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => navigate("/channels/@me")}
              >
                Voltar ao início
              </Button>
            </>
          ) : info.data ? (
            <>
               <p className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
                 <Users className="h-4 w-4" />
                 {info.data.memberCount}{" "}
                 {info.data.memberCount === 1 ? "membro" : "membros"}
                 {info.data.server.partnered && <PartnerBadge className="ml-1 size-4" />}
               </p>

              {info.data.server.description && (
                <p className="text-sm text-muted-foreground">
                  {info.data.server.description}
                </p>
              )}
              {!info.data.alreadyMember && info.data.server.rulesEnabled && (info.data.server.rules?.length ?? 0) > 0 && (
                <div className="rounded-xl border border-white/10 bg-black/15 p-3 text-left">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Regras do servidor</p>
                  <ol className="mt-2 space-y-1.5 pl-5 text-sm text-muted-foreground">
                    {info.data.server.rules?.map((rule, index) => <li key={`${index}-${rule}`} className="list-decimal">{rule}</li>)}
                  </ol>
                  <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm">
                    <input type="checkbox" checked={acceptedRules} onChange={event => setAcceptedRules(event.target.checked)} className="mt-0.5 size-4 accent-[#4654d8]" />
                    <span>Li e aceito seguir estas regras.</span>
                  </label>
                </div>
              )}
              {info.data.alreadyMember ? (
                <Button
                  className="w-full"
                  onClick={() =>
                    navigate(`/channels/${info.data!.server.id}/first`)
                  }
                >
                  Você já é membro - abrir servidor
                </Button>
              ) : (
                <Button
                  className="w-full"
                  onClick={() => join.mutate({ code, acceptedRules })}
                  disabled={join.isPending || Boolean(info.data.server.rulesEnabled && (info.data.server.rules?.length ?? 0) > 0 && !acceptedRules)}
                >
                  {join.isPending ? "Entrando..." : "Aceitar convite"}
                </Button>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>
    </main>
  );
}
