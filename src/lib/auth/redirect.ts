export const DEFAULT_AUTH_REDIRECT = "/meu-universo";

const INTERNAL_REDIRECT_BASE = "https://palavras.local";
const MAX_REDIRECT_LENGTH = 900;

function isUnsafeRedirectValue(value: string) {
  return (
    !value ||
    value.length > MAX_REDIRECT_LENGTH ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(value)
  );
}

export function sanitizeAuthRedirect(
  value: string | null | undefined,
  fallback = DEFAULT_AUTH_REDIRECT
) {
  const cleanFallback =
    typeof fallback === "string" && fallback.startsWith("/") && !fallback.startsWith("//")
      ? fallback
      : DEFAULT_AUTH_REDIRECT;

  if (typeof value !== "string") return cleanFallback;

  const trimmed = value.trim();
  if (isUnsafeRedirectValue(trimmed)) return cleanFallback;

  try {
    const parsed = new URL(trimmed, INTERNAL_REDIRECT_BASE);
    if (parsed.origin !== INTERNAL_REDIRECT_BASE) return cleanFallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}` || cleanFallback;
  } catch {
    return cleanFallback;
  }
}

export function buildAuthCallbackUrl(origin: string, nextPath: string) {
  const url = new URL("/auth/callback", origin);
  url.searchParams.set("next", sanitizeAuthRedirect(nextPath));
  return url.toString();
}

export function buildLoginPath(
  nextPath: string | null | undefined = DEFAULT_AUTH_REDIRECT,
  options: {
    error?: string | null;
    lang?: string | null;
    mode?: "signup" | "login" | "forgot" | "reset-password" | "access-code";
    reason?: string | null;
  } = {}
) {
  const params = new URLSearchParams({
    next: sanitizeAuthRedirect(nextPath),
  });

  if (options.error) params.set("error", options.error);
  if (options.mode) params.set("mode", options.mode);
  if (options.reason) params.set("reason", options.reason);
  if (options.lang === "en" || options.lang === "pt-BR") {
    params.set("lang", options.lang);
  }

  return `/entrar?${params.toString()}`;
}

export function buildLoginPathWithError(error: string, nextPath: string) {
  return buildLoginPath(nextPath, { error });
}

// A remembered session may skip ordinary sign-in, but never password recovery
// or an explicit sign-out/error flow. Prevent next=/entrar redirect loops.
export function getExistingSessionDestination(search: string) {
  const params = new URLSearchParams(search);
  if (["forgot", "reset-password"].includes(params.get("mode") ?? "") ||
      params.has("error") || params.get("signed_out") === "1") return null;
  const next = sanitizeAuthRedirect(params.get("next"));
  const pathname = new URL(next, INTERNAL_REDIRECT_BASE).pathname;
  return pathname === "/entrar" || pathname === "/auth/signout"
    ? DEFAULT_AUTH_REDIRECT : next;
}
