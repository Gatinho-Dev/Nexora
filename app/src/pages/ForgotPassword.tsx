import { useState } from "react";
import { Link } from "react-router";
import { Loader2, MailCheck } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AccountScreen } from "@/components/auth/AccountScreen";
import { Seo } from "@/lib/seo";

/**
 * Esqueci minha senha — anti-enumeração: a resposta é sempre a mesma,
 * exista ou não uma conta com o e-mail informado.
 */
export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const request = trpc.account.requestPasswordReset.useMutation({
    onSuccess: () => setSent(true),
  });

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim() || request.isPending) return;
    request.mutate({ email: email.trim() });
  };

  return (
    <>
      <Seo title="Recuperar senha" noindex canonicalPath="/forgot-password" />
      <AccountScreen>
        {sent ? (
          <div className="flex flex-col items-center text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#5865F2]/15 text-[#8e9aff]">
              <MailCheck className="h-6 w-6" aria-hidden />
            </span>
            <h1 className="mt-4 text-xl font-bold text-white">
              Verifique seu e-mail
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted2">
              Se houver uma conta Nexora associada a{" "}
              <strong className="text-white">{email.trim()}</strong>, enviaremos
              as instruções de recuperação.
            </p>
            <p className="mt-3 text-xs text-muted2">
              Não recebeu? Verifique a caixa de spam ou{" "}
              <button
                type="button"
                onClick={() => setSent(false)}
                className="font-medium text-[#00A8FC] hover:underline"
              >
                tente novamente
              </button>
              .
            </p>
            <Button
              asChild
              variant="ghost"
              className="mt-6 w-full text-sm text-muted2 hover:bg-white/[0.05] hover:text-white"
            >
              <Link to="/login">Voltar para o login</Link>
            </Button>
          </div>
        ) : (
          <>
            <header>
              <h1 className="text-2xl font-bold tracking-[-0.02em] text-white">
                Esqueci minha senha
              </h1>
              <p className="mt-1.5 text-sm text-muted2">
                Informe o e-mail da sua conta e enviaremos as instruções.
              </p>
              <p className="mt-2 text-[11px] leading-4 text-muted2">
                Contas sem e-mail cadastrado não podem usar a recuperação por
                e-mail; adicione um e-mail nas configurações da conta.
              </p>
            </header>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label
                  htmlFor="email"
                  className="text-xs font-semibold uppercase tracking-wider text-muted2"
                >
                  E-mail
                </Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  disabled={request.isPending}
                  required
                  className="h-12 rounded-lg border-black/20 bg-rail text-base text-white"
                />
              </div>

              {request.isError && (
                <p role="alert" className="text-sm text-red-400">
                  Não foi possível enviar a solicitação. Tente novamente em
                  instantes.
                </p>
              )}

              <Button
                type="submit"
                disabled={request.isPending || !email.trim()}
                aria-busy={request.isPending}
                className="h-12 w-full rounded-md bg-[#5865F2] text-base font-semibold text-white hover:bg-[#4752C4]"
              >
                {request.isPending && (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                )}
                {request.isPending ? "Enviando..." : "Enviar instruções"}
              </Button>
            </form>

            <p className="mt-6 text-sm text-muted2">
              Lembrou a senha?{" "}
              <Link
                to="/login"
                className="font-medium text-[#00A8FC] transition-colors hover:text-[#4dbaff] hover:underline"
              >
                Entrar
              </Link>
            </p>
          </>
        )}
      </AccountScreen>
    </>
  );
}
