// The session cookie is shared by app. and shares. (Domain=.w3runn3rs.com).
//
// It used to be host-only on app., named "better-auth.session_token". Widening
// it under the same name would leave browsers with two cookies of one name (the
// old host-only one can't be replaced by a domain one), and a stale copy could
// shadow the good one and lock people out of signing in. So it has a new name,
// and the middleware moves the old cookie over on the next page: the signature
// covers only the value, so nobody is signed out.
//
// No server-only imports: the middleware uses this.
import { NextResponse, type NextRequest } from "next/server"
import { isProductionHost, ROOT_DOMAIN } from "./hosts"

export const SESSION_COOKIE_PREFIX = "werunners"
/** = Better Auth's default session length, which lib/auth doesn't change. */
const SESSION_MAX_AGE = 60 * 60 * 24 * 7

const LEGACY = "better-auth.session_token"
const CURRENT = `${SESSION_COOKIE_PREFIX}.session_token`
const SECURE = "__Secure-"

/** Cookie domain for a host: shared on our domains, host-only anywhere else. */
export function sessionCookieDomain(host: string | null | undefined): string | undefined {
  return isProductionHost(host) ? `.${ROOT_DOMAIN}` : undefined
}

export type LegacySession = { secure: boolean; /** null = there's already a new cookie, just drop the old one. */ value: string | null }

/** The old session cookie of this request, if it still carries one. */
export function findLegacySession(request: NextRequest): LegacySession | null {
  for (const secure of [true, false]) {
    const prefix = secure ? SECURE : ""
    const old = request.cookies.get(prefix + LEGACY)?.value
    if (old) return { secure, value: request.cookies.has(prefix + CURRENT) ? null : old }
  }
  return null
}

/** Puts the session under its new name in the request, so this same page load already sees it. */
export function upgradeRequestCookies(request: NextRequest, legacy: LegacySession): void {
  const prefix = legacy.secure ? SECURE : ""
  if (legacy.value) request.cookies.set(prefix + CURRENT, legacy.value)
  request.cookies.delete(prefix + LEGACY)
}

/** And in the browser: sets the new cookie and removes the old one. */
export function upgradeBrowserCookies(request: NextRequest, response: NextResponse, legacy: LegacySession): void {
  const prefix = legacy.secure ? SECURE : ""
  const base = { path: "/", httpOnly: true, sameSite: "lax" as const, secure: legacy.secure }
  if (legacy.value) {
    response.cookies.set(prefix + CURRENT, legacy.value, {
      ...base,
      maxAge: SESSION_MAX_AGE,
      domain: sessionCookieDomain(request.headers.get("host")),
    })
  }
  // Browsers ignore changes to a __Secure- cookie without the Secure flag, deletions included.
  // An expiry date, not maxAge 0: Next repeats middleware cookies on pages and drops a 0.
  response.cookies.set(prefix + LEGACY, "", { ...base, expires: new Date(0) })
}
