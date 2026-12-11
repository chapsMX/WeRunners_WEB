// Server-only: Suunto Cloud API (ApiZone) — OAuth2 and workouts.
// Notes: docs/device-integrations.md › Suunto. The OAuth host is
// cloudapi-oauth.suunto.com (the OpenAPI spec shows the wrong one).
import { randomBytes } from "node:crypto"

const OAUTH_HOST = "https://cloudapi-oauth.suunto.com"
export const SUUNTO_API = "https://cloudapi.suunto.com"

/** Refresh the access token when it has less than this left. */
const REFRESH_MARGIN_MS = 10 * 60 * 1000

export class SuuntoApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "SuuntoApiError"
    this.status = status
  }
}

function env(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set`)
  return value
}

/** Client-level auth for /oauth/token: Basic base64(client_id:client_secret). */
function basicAuth(): string {
  return `Basic ${Buffer.from(`${env("SUUNTO_CLIENT_ID")}:${env("SUUNTO_CLIENT_SECRET")}`).toString("base64")}`
}

export function newOAuthState(): string {
  return randomBytes(24).toString("base64url")
}

/** No PKCE and no scope parameter (the app's scope is set in ApiZone). */
export function buildAuthorizeUrl(state: string): string {
  const url = new URL(`${OAUTH_HOST}/oauth/authorize`)
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: env("SUUNTO_CLIENT_ID"),
    redirect_uri: env("SUUNTO_REDIRECT_URI"),
    state,
  }).toString()
  return url.toString()
}

export type SuuntoToken = {
  accessToken: string
  refreshToken: string
  expiresAt: Date
  scope: string | null
  username: string
}

/** Payload of a JWT, without verifying it (it came from Suunto over TLS). */
export function decodeJwtPayload(jwt: string): Record<string, unknown> | null {
  const part = jwt.split(".")[1]
  if (!part) return null
  try {
    const v = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as unknown
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

type TokenResponse = {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  scope?: string
  user?: string
}

/**
 * Normalizes a token response. Username: `user`, else the JWT's `user` claim.
 * Expiry: the JWT's `exp`, else now + expires_in. Exported for tests.
 */
export function parseTokenResponse(data: TokenResponse, now = Date.now()): SuuntoToken | null {
  if (!data.access_token || !data.refresh_token) return null
  const claims = decodeJwtPayload(data.access_token)
  const username =
    typeof data.user === "string" && data.user ? data.user : typeof claims?.user === "string" ? claims.user : null
  if (!username) return null
  const exp = typeof claims?.exp === "number" ? claims.exp * 1000 : null
  const expiresAt = new Date(exp ?? now + (typeof data.expires_in === "number" ? data.expires_in : 86400) * 1000)
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt,
    scope: typeof data.scope === "string" ? data.scope : null,
    username,
  }
}

/** POST /oauth/token — Suunto takes the parameters in the query string. */
async function tokenRequest(params: Record<string, string>): Promise<SuuntoToken> {
  const url = new URL(`${OAUTH_HOST}/oauth/token`)
  url.search = new URLSearchParams(params).toString()
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: basicAuth(), Accept: "application/json" },
    cache: "no-store",
  })
  // Never log the body of a token response.
  if (!res.ok) throw new SuuntoApiError("Token request failed", res.status)
  const token = parseTokenResponse((await res.json()) as TokenResponse)
  if (!token) throw new SuuntoApiError("Token response missing fields", res.status)
  return token
}

export function exchangeCode(code: string): Promise<SuuntoToken> {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: env("SUUNTO_REDIRECT_URI") })
}

/** Returns a new access token AND a new refresh token: always persist both. */
export function refreshTokens(refreshToken: string): Promise<SuuntoToken> {
  return tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken })
}

/** 400/401/403 on refresh = the grant is gone (revoked in Suunto App, expired) → reconnect. */
export function isRevokedError(e: unknown): boolean {
  return e instanceof SuuntoApiError && (e.status === 400 || e.status === 401 || e.status === 403)
}

export function needsRefresh(tokenExpiresAt: Date, now = Date.now()): boolean {
  return tokenExpiresAt.getTime() - now < REFRESH_MARGIN_MS
}

/** GET /oauth/deauthorize — revokes our access for this user. */
export async function deauthorize(accessToken: string): Promise<void> {
  const url = new URL(`${OAUTH_HOST}/oauth/deauthorize`)
  url.searchParams.set("client_id", env("SUUNTO_CLIENT_ID"))
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" })
  if (!res.ok) throw new SuuntoApiError("Deauthorize failed", res.status)
}

/** workoutKey = 24-char hex (a wrong key returns 500, not 404). */
export function isWorkoutKey(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{24}$/i.test(value)
}

/** GET /v3/workouts/{key} — full JSON summary (the workout itself, unwrapped). */
export async function getWorkout(accessToken: string, workoutKey: string): Promise<unknown> {
  if (!isWorkoutKey(workoutKey)) throw new SuuntoApiError("Unexpected workoutKey", 400)
  const res = await fetch(`${SUUNTO_API}/v3/workouts/${workoutKey}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Ocp-Apim-Subscription-Key": env("SUUNTO_SUBSCRIPTION_KEY"),
      Accept: "application/json",
    },
    cache: "no-store",
  })
  if (!res.ok) throw new SuuntoApiError("GET workout failed", res.status)
  // Envelope: { error, payload, metadata }.
  const data = (await res.json()) as { error?: unknown; payload?: unknown }
  if (data?.error) throw new SuuntoApiError("GET workout returned an error", res.status)
  return data?.payload ?? data
}

/** Larger than this is not a running FIT (a marathon at 1 s is ~1 MB). */
export const MAX_FIT_BYTES = 20 * 1024 * 1024

/** GET /v3/workouts/{key}/fit — the workout as a FIT file; null if Suunto has none (404). */
export async function getWorkoutFit(accessToken: string, workoutKey: string): Promise<Uint8Array | null> {
  if (!isWorkoutKey(workoutKey)) throw new SuuntoApiError("Unexpected workoutKey", 400)
  const res = await fetch(`${SUUNTO_API}/v3/workouts/${workoutKey}/fit`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Ocp-Apim-Subscription-Key": env("SUUNTO_SUBSCRIPTION_KEY"),
    },
    cache: "no-store",
  })
  if (res.status === 404) return null
  if (!res.ok) throw new SuuntoApiError("GET workout FIT failed", res.status)
  const declared = Number(res.headers.get("content-length"))
  if (declared > MAX_FIT_BYTES) throw new SuuntoApiError("Workout FIT too large", 413)
  const buf = new Uint8Array(await res.arrayBuffer())
  if (buf.byteLength > MAX_FIT_BYTES) throw new SuuntoApiError("Workout FIT too large", 413)
  return buf
}

/** Log-safe error summary (never tokens or bodies). */
export function describeSuuntoError(e: unknown) {
  if (e instanceof SuuntoApiError) return { message: e.message, status: e.status }
  if (e instanceof Error) return { message: e.message }
  return { message: String(e) }
}
