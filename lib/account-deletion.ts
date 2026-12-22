// Server-only: a runner deletes their own account.
//
// The user row is really deleted, so everything that hangs off it goes with it
// (sessions, sign-in, memberships, follows, records, device connections, runs).
// The exception: runs that counted for a club stay in its totals. Before the
// delete they move to a new "Deleted user" row (User.deletedAt) with no personal
// data and an unrelated id, keeping only club, distance, duration, UTC day and
// the source brand. No personal column has to be remembered and wiped.
//
// What isn't linked by a foreign key (waitlist, invites, applications, stored
// webhooks, images) is cleaned up explicitly here.
import type { Prisma } from "@prisma/client"
import { leaveMembership } from "@/lib/clubs"

type Tx = Prisma.TransactionClient

/** Stored name; screens show their own translated "Deleted user". */
export const DELETED_USER_NAME = "Deleted user"
/** Reserved TLD: can never receive mail, so nobody can sign in with it. */
const deletedEmail = (id: string) => `deleted-${id}@deleted.invalid`

export type DeletedAccount = {
  email: string
  name: string
  locale: string
  /** Counted runs that stay with their club(s). */
  keptRuns: number
  /** The club they owned, now without an owner. */
  ownedClub: { name: string; slug: string } | null
  /** Slug of the club they were in, to refresh its page. */
  clubSlug: string | null
  /** Their images nobody else uses: to delete from storage once this commits. */
  images: string[]
}

export type DeleteAccountOutcome =
  | { ok: true; account: DeletedAccount }
  | { ok: false; error: "not_found" | "admin" | "mismatch" }

/** Why this account can't be deleted from the app, or null. */
export async function deletionBlock(tx: Pick<Tx, "user">, userId: string, typedUsername: string) {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: { username: true, role: true, deletedAt: true, _count: { select: { outreachSent: true } } },
  })
  if (!user || user.deletedAt) return "not_found" as const
  // Admins (and whoever sent outreach, which keeps its sender) are handled by hand.
  if (user.role === "ADMIN" || user._count.outreachSent > 0) return "admin" as const
  const typed = typedUsername.trim().replace(/^@/, "").toLowerCase()
  return user.username && typed === user.username ? null : ("mismatch" as const)
}

/** Everything in the database, in one transaction. Providers and storage are the caller's. */
export async function deleteAccount(
  tx: Tx,
  userId: string,
  typedUsername: string,
  now = new Date()
): Promise<DeleteAccountOutcome> {
  // A second click waits here and then finds nothing; a run arriving right now
  // waits too, and then has no user to attach to.
  await tx.$queryRaw`SELECT "id" FROM "user" WHERE "id" = ${userId} FOR UPDATE`
  const blocked = await deletionBlock(tx, userId, typedUsername)
  if (blocked) return { ok: false, error: blocked }

  const user = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      email: true,
      name: true,
      locale: true,
      image: true,
      bannerUrl: true,
      ownedClub: { select: { name: true, slug: true } },
      memberships: { where: { activeUserId: { not: null } }, select: { id: true, clubId: true, club: { select: { slug: true } } } },
      garminConnection: { select: { garminUserId: true } },
      polarConnection: { select: { polarUserId: true } },
      suuntoConnection: { select: { suuntoUsername: true } },
    },
  })

  for (const m of user.memberships) await leaveMembership(tx, m, now)
  const keptRuns = await keepCountedRuns(tx, userId, now)
  await deleteUnlinkedData(tx, userId, user.email)
  if (user.garminConnection) await deleteGarminEvents(tx, user.garminConnection.garminUserId)
  if (user.polarConnection) {
    await tx.$executeRaw`DELETE FROM "polar_webhook_events" WHERE "payload"->>'user_id' = ${user.polarConnection.polarUserId}`
  }
  if (user.suuntoConnection) {
    await tx.suuntoWebhookEvent.deleteMany({ where: { username: user.suuntoConnection.suuntoUsername } })
  }
  await tx.user.delete({ where: { id: userId } })

  return {
    ok: true,
    account: {
      email: user.email,
      name: user.name,
      locale: user.locale,
      keptRuns,
      ownedClub: user.ownedClub,
      clubSlug: user.memberships[0]?.club.slug ?? null,
      images: await unusedImages(tx, [user.image, user.bannerUrl]),
    },
  }
}

/** Moves the runs that counted for a club to a new "Deleted user", stripped. */
async function keepCountedRuns(tx: Tx, userId: string, now: Date): Promise<number> {
  const counted = { userId, countsForLeaderboard: true, clubId: { not: null } }
  if ((await tx.activity.count({ where: counted })) === 0) return 0

  // Raw provider data and route shapes hang off the run: they don't move with it.
  const ofUser = { activity: { userId } }
  await tx.garminActivity.deleteMany({ where: ofUser })
  await tx.polarActivity.deleteMany({ where: ofUser })
  await tx.suuntoActivity.deleteMany({ where: ofUser })
  await tx.activityRoute.deleteMany({ where: ofUser })
  await tx.personalRecord.deleteMany({ where: { userId } })

  const ghost = await tx.user.create({
    data: { name: DELETED_USER_NAME, email: deletedEmail(crypto.randomUUID()), deletedAt: now },
    select: { id: true },
  })
  // The exact start time would match the run to the same one elsewhere, so only
  // the UTC day stays: the same week and month on every leaderboard. Noon, not
  // midnight, so it doesn't read as "yesterday" in the Americas.
  return tx.$executeRaw`
    UPDATE "activities" SET
      "userId" = ${ghost.id},
      "activityDate" = date_trunc('day', "activityDate") + interval '12 hours',
      "createdAt" = date_trunc('day', "createdAt"),
      "activityType" = 'RUN',
      "title" = NULL, "externalId" = NULL, "shortId" = NULL,
      "providerActivityType" = NULL, "startTimeOffsetSeconds" = NULL,
      "deviceName" = NULL, "parentExternalId" = NULL,
      "elevationGainMeters" = NULL, "elevationLossMeters" = NULL,
      "avgHeartRate" = NULL, "maxHeartRate" = NULL, "avgCadence" = NULL, "calories" = NULL,
      "startLat" = NULL, "startLng" = NULL
    WHERE "userId" = ${userId} AND "countsForLeaderboard" AND "clubId" IS NOT NULL`
}

/** Rows about this person that only match by email or by a plain id column. */
async function deleteUnlinkedData(tx: Tx, userId: string, email: string) {
  const byEmail = { equals: email, mode: "insensitive" as const }
  // Outreach emails go with their waitlist entry.
  await tx.waitlistEntry.deleteMany({ where: { email: byEmail } })
  await tx.clubOwnerInvite.deleteMany({ where: { email: byEmail } })
  await tx.ambassadorApplication.deleteMany({ where: { OR: [{ userId }, { email: byEmail }] } })
  await tx.verification.deleteMany({ where: { OR: [{ value: userId }, { identifier: byEmail }] } })
  await tx.clubJoinRequest.updateMany({ where: { decidedById: userId }, data: { decidedById: null } })
  await tx.club.updateMany({ where: { contactEmail: byEmail }, data: { contactEmail: null } })

  // A club request nobody approved is withdrawn; an approved club stays, without their email.
  await tx.clubRegistration.deleteMany({
    where: { enabled: false, club: null, OR: [{ requestedById: userId }, { email: byEmail }] },
  })
  const registration = await tx.clubRegistration.findFirst({ where: { email: byEmail }, select: { id: true } })
  if (registration) {
    await tx.clubRegistration.update({ where: { id: registration.id }, data: { email: deletedEmail(registration.id) } })
  }
}

/** Garmin can batch several runners in one push: take out only this one's items. */
async function deleteGarminEvents(tx: Tx, garminUserId: string) {
  const events = await tx.$queryRaw<{ id: string; payload: unknown }[]>`
    SELECT "id", "payload" FROM "garmin_webhook_events" WHERE position(${garminUserId} in "payload"::text) > 0`
  for (const { id, payload } of events) {
    const rest = withoutGarminUser(payload, garminUserId)
    if (rest) await tx.garminWebhookEvent.update({ where: { id }, data: { payload: rest as Prisma.InputJsonValue } })
    else await tx.garminWebhookEvent.delete({ where: { id } })
  }
}

/** The payload without that runner's items, or null when nothing else is in it. */
export function withoutGarminUser(payload: unknown, garminUserId: string): Record<string, unknown> | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null
  const rest: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(payload)) {
    if (!Array.isArray(value)) continue
    const others = value.filter((item) => (item as { userId?: unknown } | null)?.userId !== garminUserId)
    if (others.length > 0) rest[key] = others
  }
  return Object.keys(rest).length > 0 ? rest : null
}

/** Of these images, the ones no other profile, club or event uses (runs after the user is gone). */
async function unusedImages(tx: Tx, urls: (string | null)[]): Promise<string[]> {
  const unused: string[] = []
  for (const url of new Set(urls.filter((u): u is string => Boolean(u)))) {
    const uses =
      (await tx.user.count({ where: { OR: [{ image: url }, { bannerUrl: url }] } })) +
      (await tx.club.count({ where: { OR: [{ logoUrl: url }, { bannerUrl: url }] } })) +
      (await tx.clubRegistration.count({ where: { logoUrl: url } })) +
      (await tx.event.count({ where: { OR: [{ coverImageUrl: url }, { cardImageUrl: url }] } }))
    if (uses === 0) unused.push(url)
  }
  return unused
}
