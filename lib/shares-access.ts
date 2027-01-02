// Server-only: who can open Shares. While it's being built, only superadmins
// (User.role = ADMIN) and the demo account (SharesProfile.demo, set by hand in the
// database); everyone else gets a 404.
import { cache } from "react"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { APP_ORIGIN, isSharesHost, SHARES_ORIGIN, SHARES_PATH } from "@/lib/hosts"
import { prisma } from "@/lib/prisma"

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
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true, timezone: true, connectedProvider: true, sharesProfile: { select: { demo: true } } },
  })
  const demo = user?.sharesProfile?.demo ?? false
  if (!user || (user.role !== "ADMIN" && !demo)) notFound()
  // First visit: from here on, the samples of their runs are kept (lib/shares/runs).
  if (!user.sharesProfile) {
    await prisma.sharesProfile.createMany({ data: { userId: user.id }, skipDuplicates: true })
  }
  return { id: user.id, name: user.name, timezone: user.timezone, connectedProvider: user.connectedProvider, demo }
})

/** Builds links inside Shares: /x on its own domain, /shares/x on localhost and previews. */
export async function sharesLinks(): Promise<(path: string) => string> {
  const base = isSharesHost((await headers()).get("host")) ? "" : SHARES_PATH
  return (path) => `${base}${path}` || "/"
}
