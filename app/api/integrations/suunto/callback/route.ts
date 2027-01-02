import { NextResponse, type NextRequest } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { connectReturnUrl } from "@/lib/shares-connect"
import { deauthorize, describeSuuntoError, exchangeCode } from "@/lib/suunto/client"
import { saveSuuntoConnection } from "@/lib/suunto/connection"
import type { SuuntoResult } from "@/lib/suunto/results"
import { SUUNTO_OAUTH_COOKIE, SUUNTO_OAUTH_COOKIE_PATH, parseSuuntoOAuthState } from "@/lib/suunto/oauth-state"

// Step 2 of Suunto OAuth2: validate state, exchange the code, store the
// connection (encrypted tokens). Suunto returns ?error=… when the user declines.
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.redirect(new URL("/auth/sign-in", request.url))

  const params = request.nextUrl.searchParams
  const stored = parseSuuntoOAuthState(request.cookies.get(SUUNTO_OAUTH_COOKIE)?.value)
  const home = await connectReturnUrl(request, session.user.id, stored)
  const finish = (result: SuuntoResult) => {
    home.searchParams.set("suunto", result)
    const response = NextResponse.redirect(home)
    response.cookies.delete({ name: SUUNTO_OAUTH_COOKIE, path: SUUNTO_OAUTH_COOKIE_PATH })
    return response
  }
  if (!stored || stored.state !== params.get("state") || stored.userId !== session.user.id) {
    return finish("invalid_state")
  }
  const code = params.get("code")
  if (!code) return finish("denied")

  try {
    const token = await exchangeCode(code)
    const result = await saveSuuntoConnection(prisma, session.user.id, token)
    // Not stored: give the grant back so it doesn't linger in the runner's Suunto App.
    if (result === "other_provider") await deauthorize(token.accessToken).catch(() => {})
    return finish(result)
  } catch (e) {
    console.error("[suunto/callback] failed", describeSuuntoError(e))
    return finish("failed")
  }
}
