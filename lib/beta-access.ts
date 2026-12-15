import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

// Beta gate. WaitlistEntry is the single source of access: with
// AppConfig.betaOpen = true any registered user gets in (and their entry is
// marked betaAccess, so closing the gate again only stops new sign-ups);
// otherwise the user's entry needs betaAccess. Emails are stored lowercased.

async function isBetaOpen(): Promise<boolean> {
  const config = await prisma.appConfig.findUnique({
    where: { id: "global" },
    select: { betaOpen: true },
  })
  return Boolean(config?.betaOpen)
}

/** Read-only check, for API routes acting on the user's behalf. */
export async function hasBetaAccess(email: string): Promise<boolean> {
  if (await isBetaOpen()) return true
  const entry = await prisma.waitlistEntry.findUnique({
    where: { email: email.trim().toLowerCase() },
    select: { betaAccess: true },
  })
  return Boolean(entry?.betaAccess)
}

/**
 * Beta check for the protected area that also keeps WaitlistEntry complete:
 * - no entry yet (signed up straight in the app) → create one;
 * - betaOpen → access, recorded on the entry (betaAccess true), so admin shows
 *   them as having access and outreach can reach them;
 * - otherwise no access → "You're on the list" (/auth/waiting), where it can be
 *   granted by hand;
 * - entry from the old landing form → stamp convertedAt the first time;
 * - came through a club invite link (inviteClubId = the cookie's club, still
 *   active) → the invite grants access and the club is remembered on the entry
 *   (admin waitlist + onboarding fallback on another device);
 * - heading to the ambassador application (ambassadorIntent) → access too.
 */
export async function resolveBetaAccess(
  user: { email: string; name?: string | null },
  inviteClubId?: string | null,
  ambassadorIntent = false
): Promise<boolean> {
  const email = user.email.trim().toLowerCase()
  const [betaOpen, entry, inviteClub] = await Promise.all([
    isBetaOpen(),
    prisma.waitlistEntry.findUnique({
      where: { email },
      select: { betaAccess: true, convertedAt: true, inviteClubId: true },
    }),
    inviteClubId
      ? prisma.club.findFirst({ where: { id: inviteClubId, active: true }, select: { id: true } })
      : Promise.resolve(null),
  ])
  const invitedTo = inviteClub?.id ?? null
  const pass = betaOpen || Boolean(invitedTo) || ambassadorIntent

  if (!entry) {
    try {
      await prisma.waitlistEntry.create({
        data: {
          email,
          name: user.name?.trim() || null,
          convertedAt: new Date(),
          ...(pass ? { betaAccess: true } : {}),
          ...(invitedTo ? { inviteClubId: invitedTo } : {}),
        },
      })
    } catch (e) {
      // Concurrent request already created it — fine (the next request, still
      // carrying the cookie, records the invite on the existing entry).
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e
    }
    return pass
  }

  const data: Prisma.WaitlistEntryUpdateInput = {}
  if (!entry.convertedAt) data.convertedAt = new Date()
  if (pass && !entry.betaAccess) data.betaAccess = true
  if (invitedTo && !entry.inviteClubId) data.inviteClub = { connect: { id: invitedTo } }
  if (Object.keys(data).length > 0) {
    await prisma.waitlistEntry.update({ where: { email }, data })
  }

  return entry.betaAccess || pass
}
