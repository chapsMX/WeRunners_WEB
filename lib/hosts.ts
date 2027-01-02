// The hosts this one deployment serves, with no server-only imports so the
// middleware and client components can use them.
//   www.    website          app.    the app          shares.    Shares

export const ROOT_DOMAIN = "w3runn3rs.com"
export const WWW_ORIGIN = `https://www.${ROOT_DOMAIN}`
export const APP_ORIGIN = `https://app.${ROOT_DOMAIN}`
export const SHARES_ORIGIN = `https://shares.${ROOT_DOMAIN}`

/** Internal path of Shares: the middleware maps shares.w3runn3rs.com/x to /shares/x. */
export const SHARES_PATH = "/shares"

export function isSharesHost(host: string | null | undefined): boolean {
  return (host ?? "").startsWith("shares.")
}

/** One of our real domains (not localhost or a Vercel preview). */
export function isProductionHost(host: string | null | undefined): boolean {
  return (host ?? "").split(":")[0].endsWith(`.${ROOT_DOMAIN}`)
}

/**
 * Whether anyone can look at Shares here, without an account. Not yet on our
 * real domains: to open Shares to the public, make this true for them too.
 */
export function isSharesOpen(host: string | null | undefined): boolean {
  return !isProductionHost(host)
}

/** /shares or /shares/…, not /shares-something. */
export function isSharesPath(pathname: string): boolean {
  return pathname === SHARES_PATH || pathname.startsWith(`${SHARES_PATH}/`)
}

/** Signing in to use Shares: one of its pages, or connecting a watch from it. */
export function isSharesCallback(callback: string): boolean {
  const url = new URL(callback, APP_ORIGIN)
  return url.origin === SHARES_ORIGIN || isSharesPath(url.pathname) || url.searchParams.get("to") === "shares"
}

/**
 * Where to go once signed in: a path of this site (no "//host"), or a page of
 * Shares, which signs in through the app. Never back into /auth/ (it would
 * loop) and never to another site.
 */
export function safeCallback(value: string | string[] | null | undefined): string {
  const v = Array.isArray(value) ? value[0] : value
  if (!v) return "/dashboard"
  if (v.startsWith("/")) {
    return v.startsWith("//") || v.startsWith("/\\") || v.startsWith("/auth/") ? "/dashboard" : v
  }
  try {
    const url = new URL(v)
    return url.origin === SHARES_ORIGIN ? url.href : "/dashboard"
  } catch {
    return "/dashboard"
  }
}
