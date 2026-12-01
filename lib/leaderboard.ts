// Server-only: the global club leaderboard (/leaderboard, dashboard, club page).
// Ranks active clubs by the kilometers that count for them (countsForLeaderboard:
// device-recorded, plausible, non-duplicate runs of members after joining —
// only those carry a clubId). Periods are UTC: week = Monday 00:00, month = 1st.
// Live aggregates: fine at today's scale; move to ClubStats / LeaderboardEntry
// snapshots (and rank-change arrows) when it isn't.
import { prisma } from "@/lib/prisma"

type Db = Pick<typeof prisma, "activity" | "club">

export const LEADERBOARD_PERIODS = ["month", "week"] as const
export type LeaderboardPeriod = (typeof LEADERBOARD_PERIODS)[number]

export function parseLeaderboardPeriod(value: unknown): LeaderboardPeriod {
  return value === "week" ? "week" : "month"
}

/** A closed month ("2026-11"): [start, end) in UTC. */
export type LeaderboardMonth = { key: string; start: Date; end: Date }

function monthOf(year: number, monthIndex: number): LeaderboardMonth {
  const start = new Date(Date.UTC(year, monthIndex, 1))
  const end = new Date(Date.UTC(year, monthIndex + 1, 1))
  return { key: `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}`, start, end }
}

/** ?month=YYYY-MM → that month, only if it's already closed (before the current one). */
export function parseLeaderboardMonth(value: unknown, now = new Date()): LeaderboardMonth | null {
  if (typeof value !== "string") return null
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value)
  if (!m) return null
  const month = monthOf(Number(m[1]), Number(m[2]) - 1)
  return month.end <= leaderboardPeriodStart("month", now) ? month : null
}

/** Closed months with counted km, newest first (the "Past months" picker). */
export async function getLeaderboardMonths(now = new Date(), db: Db = prisma): Promise<LeaderboardMonth[]> {
  const first = await db.activity.findFirst({
    where: { countsForLeaderboard: true, clubId: { not: null } },
    orderBy: { activityDate: "asc" },
    select: { activityDate: true },
  })
  if (!first) return []
  const current = leaderboardPeriodStart("month", now)
  const months: LeaderboardMonth[] = []
  for (
    let month = monthOf(first.activityDate.getUTCFullYear(), first.activityDate.getUTCMonth());
    month.end <= current;
    month = monthOf(month.start.getUTCFullYear(), month.start.getUTCMonth() + 1)
  ) {
    months.unshift(month)
  }
  return months
}

/** First instant of the period in UTC (week starts on Monday). */
export function leaderboardPeriodStart(period: LeaderboardPeriod, now = new Date()): Date {
  if (period === "month") return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const daysSinceMonday = (now.getUTCDay() + 6) % 7
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysSinceMonday))
}

export type LeaderboardClub = {
  id: string
  name: string
  slug: string
  logoUrl: string | null
  city: string | null
  country: string
}

export type ClubLeaderboardRow = {
  /** Competition ranking (ties share a place: 1, 1, 3). null = no counted km yet. */
  rank: number | null
  club: LeaderboardClub
  distanceMeters: number
  activities: number
  /** Runners with counted km in the period. */
  runners: number
  /** distanceMeters / runners (informative; the ranking is total km). */
  metersPerRunner: number
}

export type ClubLeaderboard = {
  period: LeaderboardPeriod
  start: Date
  /** Set for a closed month (final standings); null = the live, current period. */
  month: string | null
  rows: ClubLeaderboardRow[]
  /** Clubs with counted km in the period. */
  rankedClubs: number
}

/**
 * Ranked clubs first (km desc, then name), then clubs without km yet (by name),
 * so a new club can still find itself on the board.
 */
export function rankClubs(
  clubs: LeaderboardClub[],
  totals: Map<string, { meters: number; activities: number; runners: number }>
): ClubLeaderboardRow[] {
  const rows = clubs.map((club) => {
    const t = totals.get(club.id) ?? { meters: 0, activities: 0, runners: 0 }
    return {
      rank: null as number | null,
      club,
      distanceMeters: t.meters,
      activities: t.activities,
      runners: t.runners,
      metersPerRunner: t.runners > 0 ? t.meters / t.runners : 0,
    }
  })
  rows.sort((a, b) => b.distanceMeters - a.distanceMeters || a.club.name.localeCompare(b.club.name))
  rows.forEach((row, i) => {
    if (row.distanceMeters <= 0) return
    const prev = rows[i - 1]
    row.rank = prev && prev.distanceMeters === row.distanceMeters ? prev.rank : i + 1
  })
  return rows
}

export async function getClubLeaderboard(
  period: LeaderboardPeriod,
  now = new Date(),
  db: Db = prisma
): Promise<ClubLeaderboard> {
  const start = leaderboardPeriodStart(period, now)
  const rows = await rankedRows(db, { gte: start })
  return { period, start, month: null, rows, rankedClubs: rows.filter((r) => r.rank != null).length }
}

/** Final standings of a closed month: only the clubs that logged km in it. */
export async function getMonthLeaderboard(month: LeaderboardMonth, db: Db = prisma): Promise<ClubLeaderboard> {
  const rows = (await rankedRows(db, { gte: month.start, lt: month.end })).filter((r) => r.rank != null)
  return { period: "month", start: month.start, month: month.key, rows, rankedClubs: rows.length }
}

async function rankedRows(db: Db, activityDate: { gte: Date; lt?: Date }): Promise<ClubLeaderboardRow[]> {
  const where = { countsForLeaderboard: true, clubId: { not: null }, activityDate }
  const [clubs, perClub, perRunner] = await Promise.all([
    db.club.findMany({
      where: { active: true },
      select: { id: true, name: true, slug: true, logoUrl: true, city: true, country: true },
    }),
    db.activity.groupBy({ by: ["clubId"], where, _sum: { distanceMeters: true }, _count: true }),
    db.activity.groupBy({ by: ["clubId", "userId"], where }),
  ])

  const runners = new Map<string, number>()
  for (const r of perRunner) if (r.clubId) runners.set(r.clubId, (runners.get(r.clubId) ?? 0) + 1)
  const totals = new Map<string, { meters: number; activities: number; runners: number }>()
  for (const c of perClub) {
    if (!c.clubId) continue
    totals.set(c.clubId, { meters: c._sum.distanceMeters ?? 0, activities: c._count, runners: runners.get(c.clubId) ?? 0 })
  }

  return rankClubs(clubs, totals)
}

/** A club's place on the board (dashboard hero, club page badge). */
export type ClubWorldRank = { rank: number | null; rankedClubs: number; distanceMeters: number }

export async function getClubWorldRank(
  clubId: string,
  period: LeaderboardPeriod = "month",
  now = new Date(),
  db: Db = prisma
): Promise<ClubWorldRank | null> {
  const board = await getClubLeaderboard(period, now, db)
  const row = board.rows.find((r) => r.club.id === clubId)
  return row ? { rank: row.rank, rankedClubs: board.rankedClubs, distanceMeters: row.distanceMeters } : null
}
