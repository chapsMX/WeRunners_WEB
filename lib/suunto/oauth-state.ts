// Short-lived httpOnly cookie carrying the OAuth state between /connect and
// /callback (Suunto's OAuth has no PKCE). Same pattern as Polar.
import type { ConnectOrigin } from "@/lib/shares-connect"

export const SUUNTO_OAUTH_COOKIE = "suunto_oauth"
export const SUUNTO_OAUTH_COOKIE_PATH = "/api/integrations/suunto"

export type SuuntoOAuthState = { state: string; userId: string } & ConnectOrigin

export function suuntoCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: SUUNTO_OAUTH_COOKIE_PATH,
    maxAge: 10 * 60,
  }
}

export function parseSuuntoOAuthState(raw: string | undefined): SuuntoOAuthState | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<SuuntoOAuthState>
    if (typeof v.state === "string" && typeof v.userId === "string") return { state: v.state, userId: v.userId, ...(v.to === "shares" ? { to: v.to } : {}) }
  } catch {
    // fall through
  }
  return null
}
