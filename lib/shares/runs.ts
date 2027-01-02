// Server-only: this week's runs of the runners who use Shares (SharesRun).
// Runs reach us through the same webhooks as the app. Once a run is stored for
// the app, it's copied here with its samples. Nothing in this file may fail the
// webhook event: the run already counted for the club.
import { Prisma, type ActivitySource, type SharesRun } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { COMPARE_DAYS, type PastRun } from "./compare"
import { demoHistory, demoWeek } from "./demo"
import type { RunSamples } from "./samples"
import { offsetOf, weekEnd } from "./week"

/**
 * Copy a stored run to Shares, if its runner uses Shares and its week isn't over.
 * `loadSamples` only runs when it's needed (it may call the provider).
 */
export async function saveSharesRun(
  userId: string,
  source: ActivitySource,
  externalId: string,
  loadSamples: () => Promise<RunSamples | null>
): Promise<void> {
  try {
    const profile = await prisma.sharesProfile.findUnique({
      where: { userId },
      select: { user: { select: { timezone: true } } },
    })
    if (!profile) return
    const run = await prisma.activity.findUnique({
      where: { userId_source_externalId: { userId, source, externalId } },
      select: {
        activityDate: true, startTimeOffsetSeconds: true, title: true, activityType: true, deviceName: true,
        distanceMeters: true, durationSeconds: true, elevationGainMeters: true, avgHeartRate: true,
      },
    })
    if (!run) return
    const { activityDate: startedAt, startTimeOffsetSeconds, ...summary } = run
    const offset = startTimeOffsetSeconds ?? offsetOf(profile.user.timezone, startedAt)
    const expiresAt = weekEnd(startedAt, offset)
    if (expiresAt <= new Date()) return

    // Without its samples the run still belongs in the week's totals.
    const samples = await loadSamples().catch((e) => {
      console.error("[shares] samples failed", source, externalId, e instanceof Error ? e.message : String(e))
      return null
    })
    const data = { ...summary, startedAt, startTimeOffsetSeconds: offset, expiresAt }
    await prisma.sharesRun.upsert({
      where: { userId_source_externalId: { userId, source, externalId } },
      create: { userId, source, externalId, ...data, samples: samples ?? Prisma.DbNull },
      // A later push without samples must not erase the ones we have.
      update: { ...data, ...(samples ? { samples } : {}) },
    })
    console.log("[shares] run saved", source, samples ? `${samples.t.length} samples${samples.lat ? "" : ", no GPS"}` : "no samples")
  } catch (e) {
    console.error("[shares] run not saved", source, externalId, e instanceof Error ? e.message : String(e))
  }
}

/** Delete every run whose week is over. Used by the daily cron. */
export async function deleteExpiredSharesRuns(now = new Date()): Promise<number> {
  const { count } = await prisma.sharesRun.deleteMany({ where: { expiresAt: { lte: now } } })
  return count
}

export type WeekRun = Omit<SharesRun, "userId" | "expiresAt" | "createdAt" | "samples"> & { samples: RunSamples | null }

/** The runner's current week, latest run first. Expired rows never show, even before the cron deletes them. */
export async function getWeekRuns(user: { id: string; timezone: string; demo: boolean }, now = new Date()): Promise<WeekRun[]> {
  if (user.demo) return demoWeek(now, offsetOf(user.timezone, now))
  const runs = await prisma.sharesRun.findMany({
    where: { userId: user.id, expiresAt: { gt: now } },
    orderBy: { startedAt: "desc" },
    omit: { userId: true, expiresAt: true, createdAt: true },
  })
  return runs.map((run) => ({ ...run, samples: run.samples as RunSamples | null }))
}

/**
 * The runner's earlier runs, to compare this week's with. Summaries the app
 * already has (Activity), only read: Shares keeps no history of its own.
 */
export async function getHistory(user: { id: string; timezone: string; demo: boolean }, now = new Date()): Promise<PastRun[]> {
  if (user.demo) return demoHistory(now, offsetOf(user.timezone, now))
  const runs = await prisma.activity.findMany({
    // One more week: this week's first run looks back 90 days too.
    where: { userId: user.id, activityDate: { gte: new Date(now.getTime() - (COMPARE_DAYS + 7) * 86_400_000) } },
    select: { activityDate: true, distanceMeters: true, durationSeconds: true, avgHeartRate: true },
  })
  return runs.map(({ activityDate, ...run }) => ({ startedAt: activityDate, ...run }))
}
