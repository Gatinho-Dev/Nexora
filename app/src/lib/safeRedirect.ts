const FALLBACK_PATH = "/channels/@me";
const MAX_REDIRECT_LENGTH = 512;

/**
 * Aceita apenas caminhos internos da SPA. Bloqueia open redirects
 * (`//evil`, `https://…`, `/\…`) e valores vazios ou longos demais.
 */
export function safeInternalPath(
  value: string | null | undefined
): string | null {
  if (!value) return null;
  const path = value.trim();
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  if (path.includes("\\") || path.includes("://")) return null;
  if (path.length > MAX_REDIRECT_LENGTH) return null;
  if (path === "/login" || path.startsWith("/login?")) return null;
  return path;
}

export function postLoginPath(
  search: string,
  fallback = FALLBACK_PATH
): string {
  const redirect = new URLSearchParams(search).get("redirect");
  return safeInternalPath(redirect) ?? fallback;
}

export function loginPathWithRedirect(from: string): string {
  const safe = safeInternalPath(from);
  if (!safe) return "/login";
  return `/login?redirect=${encodeURIComponent(safe)}`;
}

export function registerPathWithRedirect(from: string): string {
  const safe = safeInternalPath(from);
  if (!safe) return "/register";
  return `/register?redirect=${encodeURIComponent(safe)}`;
}
