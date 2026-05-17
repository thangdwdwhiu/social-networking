export const CLIENT_AUTH_COOKIE = "client_auth";
export const LEGACY_AUTH_COOKIE = "token";
export const CLIENT_AUTH_MAX_AGE = 60 * 60 * 24 * 7;

export function getClientAuthCookieHeader() {
  const secure = typeof window !== "undefined" && window.location.protocol === "https:"
    ? "; secure"
    : "";

  return `${CLIENT_AUTH_COOKIE}=true; path=/; max-age=${CLIENT_AUTH_MAX_AGE}; samesite=lax${secure}`;
}

export function getExpiredCookieHeader(name: string) {
  return `${name}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}
