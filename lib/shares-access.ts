// Server-only: who can open Shares. Where it's open (isSharesOpen), anyone: with
// an account (no beta gate, no onboarding, no club) they see their own week, and
// without one, the sample week. Elsewhere, while it's being built, only
// superadmins (User.role = ADMIN) and the demo account (SharesProfile.demo, set
// by hand in the database); everyone else gets a 404.
import { cache } from "react"
import { headers } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { APP_ORIGIN, isProductionHost, isSharesHost, isSharesOpen, SHARES_ORIGIN, SHARES_PATH } from "@/lib/hosts"
import { prisma } from "@/lib/prisma"
import type { Brand } from "@/components/brand-logos"
import type { SignUpMethod } from "@/lib/analytics"
import { showcaseTime } from "@/lib/shares/demo"
import { isSharesOnly } from "@/lib/shares/only"
import { offsetOf } from "@/lib/shares/week"

export type SharesViewer = {
  id: string
  /** "Runner" for visitors. */
  name: string
  timezone: string
  connectedProvider: string | null
  /** Sees the sample week instead of runs of their own. */
  demo: boolean
  /** Runs for a club in We Runners. */
  inClub: boolean
  /** Has no account, or isn't signed in. */
  guest: boolean
  /** The moment their week is seen at. */
  now: Date
}

const getSession = cache(async () => auth.api.getSession({ headers: await headers() }))

/** The app's sign-in page, which brings them back to Shares. */
export async function sharesSignIn(params: { lang?: string } = {}): Promise<string> {
  const onShares = isSharesHost((await headers()).get("host"))
  const query = new URLSearchParams({ callbackUrl: onShares ? SHARES_ORIGIN : SHARES_PATH, ...params })
  return `${onShares ? APP_ORIGIN : ""}/auth/sign-in?${query}`
}

/** Where each brand's "Connect" goes. In the app: the providers only return there. */
export async function sharesConnectLinks(lang: string): Promise<(brand: Brand) => string> {
  const origin = isSharesHost((await headers()).get("host")) ? APP_ORIGIN : ""
  return (brand) => `${origin}/api/integrations/${brand}/connect?to=shares&lang=${lang}`
}

/** The clubs of We Runners, for a runner who has none. null for everyone else. */
export async function sharesClubsLink(viewer: SharesViewer, lang: string): Promise<string | null> {
  if (viewer.demo || viewer.inClub) return null
  const origin = isSharesHost((await headers()).get("host")) ? APP_ORIGIN : ""
  return `${origin}/clubs?lang=${lang}`
}

/** Whether this account can use Shares on this host. */
export async function canUseShares(host: string | null, userId: string): Promise<boolean> {
  if (isSharesOpen(host)) return true
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, sharesProfile: { select: { demo: true } } },
  })
  return user?.role === "ADMIN" || user?.sharesProfile?.demo === true
}

/** From here on, the samples of their runs are kept (lib/shares/runs). */
export async function ensureSharesProfile(userId: string): Promise<void> {
  await prisma.sharesProfile.createMany({ data: { userId }, skipDuplicates: true })
}

/** For the layout, which every Shares page has. null = visitor. */
export const sharesUserId = async () => (await getSession())?.user.id ?? null

/** The GA4 property, only on our real domain: trying Shares elsewhere isn't counted. */
export async function sharesGaId(): Promise<string | null> {
  return isProductionHost((await headers()).get("host")) ? process.env.NEXT_PUBLIC_GA_ID || null : null
}

const NEW_ACCOUNT_MS = 2 * 3_600_000

/** How they signed up, if they just did and only for Shares. */
export async function newSharesAccount(viewer: SharesViewer): Promise<SignUpMethod | null> {
  if (viewer.demo) return null
  const user = await prisma.user.findUnique({
    where: { id: viewer.id },
    select: { createdAt: true, accounts: { where: { providerId: "google" }, select: { id: true } } },
  })
  if (!user || Date.now() - user.createdAt.getTime() > NEW_ACCOUNT_MS || !(await isSharesOnly(viewer.id))) return null
  return user.accounts.length > 0 ? "google" : "email"
}

/** Who is looking. Every Shares page calls it: a layout alone doesn't guard its pages. */
export const requireSharesViewer = cache(async (): Promise<SharesViewer> => {
  const [session, requestHeaders] = await Promise.all([getSession(), headers()])
  const host = requestHeaders.get("host")
  // Where they are now, when we know: their week starts on their own Sunday.
  const localTimezone = requestHeaders.get("x-vercel-ip-timezone")
  if (!session) {
    // The middleware only sees that there's a cookie; this one has expired.
    if (!isSharesOpen(host)) redirect(await sharesSignIn())
    const timezone = localTimezone ?? "America/Mexico_City"
    const now = new Date()
    return { id: "", name: "Runner", timezone, connectedProvider: null, demo: true, inClub: false, guest: true, now: showcaseTime(now, offsetOf(timezone, now)) }
  }
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true, name: true, timezone: true, connectedProvider: true, sharesProfile: { select: { demo: true } },
      memberships: { where: { activeUserId: { not: null } }, select: { id: true } },
    },
  })
  if (!user || !(await canUseShares(host, user.id))) notFound()
  if (!user.sharesProfile) await ensureSharesProfile(user.id)
  return {
    id: user.id,
    name: user.name.trim() || "Runner",
    timezone: localTimezone ?? user.timezone,
    connectedProvider: user.connectedProvider,
    demo: user.sharesProfile?.demo ?? false,
    inClub: user.memberships.length > 0,
    guest: false,
    now: new Date(),
  }
})

/** Builds links inside Shares: /x on its own domain, /shares/x on localhost and previews. */
export async function sharesLinks(): Promise<(path: string) => string> {
  const base = isSharesHost((await headers()).get("host")) ? "" : SHARES_PATH
  return (path) => `${base}${path}` || "/"
}
