import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Loader2, ShieldCheck } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordField } from "@/components/auth/PasswordField";
import { LoginAlternatives } from "@/components/auth/LoginAlternatives";
import { AccountScreen } from "@/components/auth/AccountScreen";
import { Seo } from "@/lib/seo";
import {
  postLoginPath,
  registerPathWithRedirect,
} from "@/lib/safeRedirect";

const GENERIC_ERROR =
  "Não foi possível entrar no momento. Tente novamente em instantes.";

function friendlyError(message: string, code?: string): string {
  return code === "UNAUTHORIZED" || code === "CONFLICT"
    ? message
    : GENERIC_ERROR;
}

type FieldErrors = { identifier?: string; password?: string; code?: string };

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const destination = postLoginPath(location.search);
  const utils = trpc.useUtils();
  const { data: user } = trpc.auth.me.useQuery(undefined, {
    staleTime: 300_000,
    retry: false,
  });

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const identifierRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user && !needsTwoFactor) {
      navigate(destination, { replace: true });
    }
  }, [user, navigate, needsTwoFactor, destination]);

  const login = trpc.account.login.useMutation({
    onSuccess: async result => {
      if (result.requiresTwoFactor) {
        setNeedsTwoFactor(true);
        setCode("");
        setServerError(null);
        return;
      }
      await utils.auth.me.invalidate();
      navigate(destination, { replace: true });
    },
    onError: error => {
      setServerError(friendlyError(error.message, error.data?.code));
    },
  });

  useEffect(() => {
    if (needsTwoFactor) codeRef.current?.focus();
  }, [needsTwoFactor]);

  const handleAuthenticated = useCallback(async () => {
    await utils.auth.me.invalidate();
    navigate(destination, { replace: true });
  }, [navigate, utils, destination]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);

    const errors: FieldErrors = {};
    if (!identifier.trim())
      errors.identifier = "Informe seu usuário ou e-mail.";
    if (!password) errors.password = "Informe a senha.";
    if (needsTwoFactor && !code.trim()) errors.code = "Informe o código.";

    setFieldErrors(errors);
    if (errors.identifier) {
      identifierRef.current?.focus();
      return;
    }
    if (errors.password) {
      passwordRef.current?.focus();
      return;
    }
    if (errors.code) {
      codeRef.current?.focus();
      return;
    }

    login.mutate({
      identifier: identifier.trim(),
      password,
      ...(needsTwoFactor && code.trim() ? { code: code.trim() } : {}),
    });
  };

  const describedBy = (field: keyof FieldErrors) =>
    fieldErrors[field] ? `${field}-error` : undefined;

  return (
    <>
      <Seo title="Entrar" noindex canonicalPath="/login" />
      <AccountScreen>
        <header>
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-white">
            {needsTwoFactor ? "Verifique sua identidade" : "Bem-vindo de volta"}
          </h1>
          <p className="mt-1.5 text-sm text-muted2">
            {needsTwoFactor
              ? "Confirme com seu segundo fator de autenticação."
              : "Entre na sua conta Nexora."}
          </p>
        </header>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {!needsTwoFactor && (
            <>
              <div className="space-y-1.5">
                <Label
                  htmlFor="identifier"
                  className="text-xs font-semibold uppercase tracking-wider text-muted2"
                >
                  Nome de usuário ou e-mail
                </Label>
                <Input
                  id="identifier"
                  name="identifier"
                  ref={identifierRef}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={320}
                  value={identifier}
                  onChange={event => {
                    setIdentifier(event.target.value);
                    if (fieldErrors.identifier) {
                      setFieldErrors(previous => ({
                        ...previous,
                        identifier: undefined,
                      }));
                    }
                  }}
                  disabled={login.isPending}
                  required
                  aria-invalid={fieldErrors.identifier ? true : undefined}
                  aria-describedby={describedBy("identifier")}
                  className="h-12 rounded-lg border-black/20 bg-rail text-base text-white"
                />
                {fieldErrors.identifier && (
                  <p
                    id="identifier-error"
                    role="alert"
                    className="text-xs font-medium text-red-400"
                  >
                    {fieldErrors.identifier}
                  </p>
                )}
              </div>

              <PasswordField
                id="password"
                label="Senha"
                value={password}
                onChange={value => {
                  setPassword(value);
                  if (fieldErrors.password) {
                    setFieldErrors(previous => ({
                      ...previous,
                      password: undefined,
                    }));
                  }
                }}
                autoComplete="current-password"
                error={fieldErrors.password ?? null}
                inputRef={passwordRef}
                disabled={login.isPending}
              />

              <p className="-mt-1 text-right">
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-[#00A8FC] transition-colors hover:text-[#4dbaff] hover:underline"
                >
                  Esqueci minha senha
                </Link>
              </p>
            </>
          )}

          {needsTwoFactor && (
            <div className="space-y-1.5">
              <Label
                htmlFor="code"
                className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted2"
              >
                <ShieldCheck className="size-3.5" aria-hidden />
                Código de autenticação
              </Label>
              <Input
                id="code"
                name="code"
                ref={codeRef}
                inputMode="text"
                autoComplete="one-time-code"
                placeholder="Digite o código"
                value={code}
                onChange={event => {
                  setCode(event.target.value);
                  if (fieldErrors.code) {
                    setFieldErrors(previous => ({
                      ...previous,
                      code: undefined,
                    }));
                  }
                }}
                disabled={login.isPending}
                required
                maxLength={32}
                aria-invalid={fieldErrors.code ? true : undefined}
                aria-describedby={describedBy("code")}
                className="h-12 rounded-lg border-black/20 bg-rail text-center text-lg tracking-[0.3em] text-white"
              />
              {fieldErrors.code && (
                <p
                  id="code-error"
                  role="alert"
                  className="text-xs font-medium text-red-400"
                >
                  {fieldErrors.code}
                </p>
              )}
              <p className="text-[11px] leading-4 text-muted2">
                Use o código de 6 dígitos do seu app autenticador ou um código
                de recuperação.
              </p>
              <button
                type="button"
                disabled={login.isPending}
                onClick={() => {
                  setNeedsTwoFactor(false);
                  setFieldErrors({});
                  setPassword("");
                  setCode("");
                  setServerError(null);
                }}
                className="text-xs font-medium text-[#00A8FC] hover:text-[#4dbaff] hover:underline"
              >
                Usar outra conta
              </button>
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm font-medium text-red-400"
            >
              {serverError}
            </div>
          )}

          <Button
            type="submit"
            disabled={login.isPending}
            aria-busy={login.isPending}
            className="h-12 w-full rounded-md bg-[#5865F2] text-base font-semibold text-white hover:bg-[#4752C4]"
          >
            {login.isPending && (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            )}
            {login.isPending
              ? "Entrando..."
              : needsTwoFactor
                ? "Verificar e entrar"
                : "Entrar"}
          </Button>
        </form>

        {!needsTwoFactor && (
          <LoginAlternatives
            username={identifier}
            onAuthenticated={handleAuthenticated}
          />
        )}

        <p className="mt-6 text-sm text-muted2">
          Não tem uma conta?{" "}
          <Link
            to={registerPathWithRedirect(
              new URLSearchParams(location.search).get("redirect") ?? ""
            )}
            className="font-medium text-[#00A8FC] transition-colors hover:text-[#4dbaff] hover:underline"
          >
            Criar conta
          </Link>
        </p>
      </AccountScreen>
    </>
  );
}
