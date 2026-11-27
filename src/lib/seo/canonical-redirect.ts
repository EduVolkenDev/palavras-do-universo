/** Normalize public page transport without trusting forwarded request headers. */
export function canonicalPageRedirect(requestUrl: string, method: string): URL | null {
  if (method !== "GET" && method !== "HEAD") return null;
  const url = new URL(requestUrl);
  if (url.protocol !== "http:" || url.hostname !== "palavrasdouniverso.com") return null;
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return null;
  url.protocol = "https:";
  url.port = "";
  return url;
}
