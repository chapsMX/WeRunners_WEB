// Server-only: data for the superadmin panel's Waitlist and Activity tabs.
import type { OutreachType } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { connectedWatches, getAccessStatus, normalizeEmail, type AccessState, type WatchProvider } from "@/lib/admin/access-status"

type Db = typeof prisma

export const ADMIN_LATEST_ACTIVITIES = 15
const ACTIVE_WINDOW_DAYS = 30

// ── Waitlist ────────────────────────────────────────────────

/** Waiting for access (betaAccess = false). */
export type WaitlistRow = {
  id: string
  email: string
  name: string | null
  createdAt: Date
  /** Came through this club's invite link (which granted access). */
  inviteClubName: string | null
  /** Already signed up in the app (waiting on the "You're on the list" screen). */
  hasAccount: boolean
}

/** Has beta access: where they stand (lib/admin/access-status). */
export type AccessRow = WaitlistRow &
  AccessState & {
    account: {
      name: string
      username: string | null
      locale: string
      createdAt: Date
      onboarded: boolean
      clubName: string | null
      watches: WatchProvider[]
    } | null
    /** From outreach_emails: emails that went out (SENT) and the last one. */
    outreach: { sent: number; attempts: number; last: { sentAt: Date; type: OutreachType } | null }
  }

/**
 * Everyone on the waitlist: who's waiting (oldest first) and, for those with
 * access (newest first), whether they're active, missing onboarding or haven't
 * created their account. One query for the matching accounts (by email).
 */
export async function getWaitlistOverview(db: Db = prisma) {
  const entries = await db.waitlistEntry.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true, name: true, createdAt: true, betaAccess: true, inviteClub: { select: { name: true } } },
  })
  const users = await db.user.findMany({
    where: { email: { in: entries.map((e) => normalizeEmail(e.email)), mode: "insensitive" } },
    select: {
      email: true,
      name: true,
      username: true,
      locale: true,
      createdAt: true,
      onboardingCompletedAt: true,
      memberships: { where: { activeUserId: { not: null } }, select: { club: { select: { name: true } } } },
      garminConnection: { select: { isActive: true } },
      polarConnection: { select: { isActive: true } },
      suuntoConnection: { select: { isActive: true } },
    },
  })
  const byEmail = new Map(users.map((u) => [normalizeEmail(u.email), u]))
  const outreach = await db.outreachEmail.findMany({
    where: { waitlistEntryId: { in: entries.filter((e) => e.betaAccess).map((e) => e.id) } },
    orderBy: { sentAt: "desc" },
    select: { waitlistEntryId: true, sentAt: true, type: true, status: true },
  })
  const outreachByEntry = new Map<string, AccessRow["outreach"]>()
  for (const o of outreach) {
    const cur = outreachByEntry.get(o.waitlistEntryId) ?? { sent: 0, attempts: 0, last: null }
    cur.attempts++
    if (o.status === "SENT") {
      cur.sent++
      cur.last ??= { sentAt: o.sentAt, type: o.type }
    }
    outreachByEntry.set(o.waitlistEntryId, cur)
  }

  const pending: WaitlistRow[] = []
  const access: AccessRow[] = []
  for (const e of entries) {
    const u = byEmail.get(normalizeEmail(e.email))
    const base = { id: e.id, email: e.email, name: e.name, createdAt: e.createdAt, inviteClubName: e.inviteClub?.name ?? null, hasAccount: Boolean(u) }
    if (!e.betaAccess) {
      pending.push(base)
      continue
    }
    const accessUser = u ? { ...u, activeMembership: u.memberships[0] ?? null } : null
    access.push({
      ...base,
      ...getAccessStatus(accessUser),
      account:
        u && accessUser
          ? {
              name: u.name,
              username: u.username,
              locale: u.locale,
              createdAt: u.createdAt,
              onboarded: Boolean(u.onboardingCompletedAt),
              clubName: u.memberships[0]?.club.name ?? null,
              watches: connectedWatches(accessUser),
            }
          : null,
      outreach: outreachByEntry.get(e.id) ?? { sent: 0, attempts: 0, last: null },
    })
  }
  access.reverse()

  return {
    pending,
    access,
    totals: {
      total: entries.length,
      withAccess: access.length,
      withAccount: byEmail.size,
      onboarded: access.filter((r) => r.account?.onboarded).length,
    },
  }
}

// ── Activity ────────────────────────────────────────────────

export type ActiveUserRow = {
  id: string
  name: string
  username: string | null
  image: string | null
  clubName: string | null
  clubSlug: string | null
  device: string | null
  activities: number
  lastActivityAt: Date | null
  joinedAt: Date
}

export type LatestActivityRow = {
  id: string
  /** Short share code: public page at /r/<shortId> (else /runs/<id>). */
  shortId: string | null
  runner: { name: string; username: string | null }
  clubName: string | null
  distanceMeters: number
  durationSeconds: number
  activityDate: Date
  createdAt: Date
  source: string
  deviceName: string | null
  counts: boolean
  exclusionReason: string | null
}

/**
 * Active users = onboarded accounts (they can use the app), newest first,
 * with club, device, activity count and last run. Plus the latest runs
 * received (by ingestion time).
 */
export async function getActivityOverview(db: Db = prisma) {
  const since = new Date(Date.now() - ACTIVE_WINDOW_DAYS * 86_400_000)
  const [users, latest, perUser] = await Promise.all([
    db.user.findMany({
      where: { onboardingCompletedAt: { not: null } },
      orderBy: { onboardingCompletedAt: "desc" },
      select: {
        id: true,
        name: true,
        username: true,
        image: true,
        connectedProvider: true,
        onboardingCompletedAt: true,
        memberships: { where: { activeUserId: { not: null } }, select: { club: { select: { name: true, slug: true } } } },
      },
    }),
    db.activity.findMany({
      orderBy: { createdAt: "desc" },
      take: ADMIN_LATEST_ACTIVITIES,
      select: {
        id: true,
        shortId: true,
        distanceMeters: true,
        durationSeconds: true,
        activityDate: true,
        createdAt: true,
        source: true,
        deviceName: true,
        countsForLeaderboard: true,
        exclusionReason: true,
        club: { select: { name: true } },
        user: { select: { name: true, username: true } },
      },
    }),
    db.activity.groupBy({ by: ["userId"], _count: true, _max: { activityDate: true } }),
  ])
  const stats = new Map(perUser.map((p) => [p.userId, { count: p._count, last: p._max.activityDate }]))

  const rows: ActiveUserRow[] = users.map((u) => {
    const s = stats.get(u.id)
    const club = u.memberships[0]?.club
    return {
      id: u.id,
      name: u.name || "Runner",
      username: u.username,
      image: u.image,
      clubName: club?.name ?? null,
      clubSlug: club?.slug ?? null,
      device: u.connectedProvider,
      activities: s?.count ?? 0,
      lastActivityAt: s?.last ?? null,
      joinedAt: u.onboardingCompletedAt!,
    }
  })

  return {
    users: rows,
    totals: {
      active: rows.length,
      withClub: rows.filter((r) => r.clubName).length,
      withDevice: rows.filter((r) => r.device).length,
      ranLast30Days: rows.filter((r) => r.lastActivityAt && r.lastActivityAt >= since).length,
    },
    latest: latest.map(
      (a): LatestActivityRow => ({
        id: a.id,
        shortId: a.shortId,
        runner: { name: a.user.name || "Runner", username: a.user.username },
        clubName: a.club?.name ?? null,
        distanceMeters: a.distanceMeters,
        durationSeconds: a.durationSeconds,
        activityDate: a.activityDate,
        createdAt: a.createdAt,
        source: a.source,
        deviceName: a.deviceName,
        counts: a.countsForLeaderboard,
        exclusionReason: a.exclusionReason,
      })
    ),
  }
}

export const ADMIN_SUUNTO_EVENTS = 30

export type SuuntoEventRow = {
  id: string
  eventType: string
  username: string | null
  workoutKey: string | null
  gear: { name: string | null; manufacturer: string | null; productType: string | null } | null
  receivedAt: Date
  processed: boolean
  /** We Runners user linked to that Suunto username (any state), if any. */
  runner: { name: string; username: string | null } | null
}

const gearField = (v: unknown) => (typeof v === "string" && v ? v : null)

/**
 * Latest raw Suunto notifications (Admin › Activity), read-only: how we
 * compare `gear` across watch / phone / manual / imported workouts.
 */
export async function getSuuntoEvents(db: Db = prisma): Promise<SuuntoEventRow[]> {
  const events = await db.suuntoWebhookEvent.findMany({
    orderBy: { receivedAt: "desc" },
    take: ADMIN_SUUNTO_EVENTS,
    select: { id: true, eventType: true, username: true, workoutKey: true, payload: true, receivedAt: true, processedAt: true },
  })
  const usernames = [...new Set(events.map((e) => e.username).filter((u): u is string => Boolean(u)))]
  const links = usernames.length
    ? await db.deviceConnectionSuunto.findMany({
        where: { suuntoUsername: { in: usernames } },
        select: { suuntoUsername: true, user: { select: { name: true, username: true } } },
      })
    : []
  const runnerBy = new Map(links.map((l) => [l.suuntoUsername, l.user]))
  return events.map((e) => {
    const payload = e.payload && typeof e.payload === "object" && !Array.isArray(e.payload) ? (e.payload as Record<string, unknown>) : {}
    const g = payload.gear && typeof payload.gear === "object" ? (payload.gear as Record<string, unknown>) : null
    return {
      id: e.id,
      eventType: e.eventType,
      username: e.username,
      workoutKey: e.workoutKey,
      gear: g ? { name: gearField(g.name), manufacturer: gearField(g.manufacturer), productType: gearField(g.productType) } : null,
      receivedAt: e.receivedAt,
      processed: e.processedAt !== null,
      runner: (e.username && runnerBy.get(e.username)) || null,
    }
  })
}
