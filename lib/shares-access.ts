// Server-only: who can open Shares. While it's being built, only superadmins
// (User.role = ADMIN); everyone else gets a 404.
import { cache } from "react"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { isSuperadmin } from "@/lib/club-admin"
import { APP_ORIGIN, isSharesHost, SHARES_ORIGIN, SHARES_PATH } from "@/lib/hosts"

/** The signed-in runner. Every Shares page calls it: a layout alone doesn't guard its pages. */
export const requireSharesUser = cache(async () => {
  const requestHeaders = await headers()
  const session = await auth.api.getSession({ headers: requestHeaders })
  if (!session) {
    // The middleware only sees that there's a cookie; this one has expired.
    const onShares = isSharesHost(requestHeaders.get("host"))
    const callback = encodeURIComponent(onShares ? SHARES_ORIGIN : SHARES_PATH)
    redirect(`${onShares ? APP_ORIGIN : ""}/auth/sign-in?callbackUrl=${callback}`)
  }
  if (!(await isSuperadmin(session.user.id))) notFound()
  return session.user
})
