import { NextResponse, type NextRequest } from "next/server"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { hasBetaAccess } from "@/lib/beta-access"
import { connectOrigin, connectSignInUrl } from "@/lib/shares-connect"
import { buildAuthorizeUrl, newOAuthState } from "@/lib/suunto/client"
import { SUUNTO_OAUTH_COOKIE, suuntoCookieOptions } from "@/lib/suunto/oauth-state"

// Step 1 of Suunto OAuth2: remember a random state in a short-lived httpOnly
// cookie and send the user to Suunto's consent page.
export async function GET(request: NextRequest) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return NextResponse.redirect(connectSignInUrl(request))
  const origin = await connectOrigin(request, session.user.id)
  if (!origin.to && !(await hasBetaAccess(session.user.email))) {
    return NextResponse.redirect(new URL("/auth/waiting", request.url))
  }
  const state = newOAuthState()
  const response = NextResponse.redirect(buildAuthorizeUrl(state))
  response.cookies.set(SUUNTO_OAUTH_COOKIE, JSON.stringify({ state, userId: session.user.id, ...origin }), suuntoCookieOptions())
  return response
}
