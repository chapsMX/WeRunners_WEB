// Server-only: connecting a watch from Shares. The OAuth routes live in the app
// (each provider knows one callback address); ?to=shares on /connect brings the
// runner back to Shares and skips the app's beta gate and onboarding.
import type { NextRequest } from "next/server"
import { isProductionHost, SHARES_ORIGIN, SHARES_PATH } from "@/lib/hosts"
import { canUseShares, ensureSharesProfile } from "@/lib/shares-access"
import { isSharesOnly } from "@/lib/shares/only"

/** Kept in the OAuth cookie between /connect and /callback. */
export type ConnectOrigin = { to?: "shares" }

export const wantsShares = (request: NextRequest) => request.nextUrl.searchParams.get("to") === "shares"

/** Sign in (or up) first, and come back to /connect or to the dashboard. */
export function connectSignInUrl(request: NextRequest): URL {
  const url = new URL("/auth/sign-in", request.url)
  if (!wantsShares(request)) {
    url.searchParams.set("callbackUrl", "/dashboard")
    return url
  }
  url.searchParams.set("callbackUrl", `${request.nextUrl.pathname}?to=shares`)
  url.searchParams.set("mode", "signup")
  const lang = request.nextUrl.searchParams.get("lang")
  if (lang) url.searchParams.set("lang", lang)
  return url
}

/**
 * Connecting from Shares, by someone who can use it. From here on their runs are
 * Shares' too, even if they never opened its page before.
 */
export async function connectOrigin(request: NextRequest, userId: string): Promise<ConnectOrigin> {
  if (!wantsShares(request) || !(await canUseShares(request.headers.get("host"), userId))) return {}
  await ensureSharesProfile(userId)
  return { to: "shares" }
}

/**
 * Where the runner lands after the provider: Shares if they came from it. Also
 * without a valid cookie, if they use nothing else: the dashboard would send
 * them to the app's onboarding.
 */
export async function connectReturnUrl(request: NextRequest, userId: string, origin: ConnectOrigin | null): Promise<URL> {
  if (origin?.to !== "shares" && !(await isSharesOnly(userId))) return new URL("/dashboard", request.url)
  return new URL(isProductionHost(request.headers.get("host")) ? SHARES_ORIGIN : SHARES_PATH, request.url)
}
