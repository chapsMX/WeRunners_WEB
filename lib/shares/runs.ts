// Server-only: this week's runs of the runners who use Shares (SharesRun).
// Runs reach us through the same webhooks as the app. Once a run is stored for
// the app, it's copied here with its samples (saveSharesRun), which may never
// fail the webhook event: the run already counted for the club. Runners who use
// nothing but Shares have their runs stored only here (saveSharesOnlyRun).
import { Prisma, type ActivitySource, type SharesRun } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { demoWeek } from "./demo"
import type { RunSamples } from "./samples"
import { offsetOf, weekEnd } from "./week"

/** A run without its samples. */
export type RunSummary = Pick<
  SharesRun,
  "startedAt" | "title" | "activityType" | "deviceName" | "distanceMeters" | "durationSeconds" | "elevationGainMeters" | "avgHeartRate"
> & { startTimeOffsetSeconds: number | null }

type RunKey = { userId: string; source: ActivitySource; externalId: string }

/** Insert or update a run, unless its week is over. */
async function storeRun(
  key: RunKey,
  run: RunSummary,
  timezone: string,
  loadSamples: () => Promise<RunSamples | null>
): Promise<void> {
  const offset = run.startTimeOffsetSeconds ?? offsetOf(timezone, run.startedAt)
  const expiresAt = weekEnd(run.startedAt, offset)
  if (expiresAt <= new Date()) return

  // Without its samples the run still belongs in the week's totals.
  const samples = await loadSamples().catch((e) => {
    console.error("[shares] samples failed", key.source, key.externalId, e instanceof Error ? e.message : String(e))
    return null
  })
  const data = { ...run, startTimeOffsetSeconds: offset, expiresAt }
  await prisma.sharesRun.upsert({
    where: { userId_source_externalId: key },
    create: { ...key, ...data, samples: samples ?? Prisma.DbNull },
    // A later push without samples must not erase the ones we have.
    update: { ...data, ...(samples ? { samples } : {}) },
  })
  console.log("[shares] run saved", key.source, samples ? `${samples.t.length} samples${samples.lat ? "" : ", no GPS"}` : "no samples")
}

/**
 * Keep a run of someone who only uses Shares. It's stored nowhere else, so a
 * failure is thrown and the webhook event stays pending for a retry.
 */
export async function saveSharesOnlyRun(
  key: RunKey,
  run: RunSummary,
  loadSamples: () => Promise<RunSamples | null>
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: key.userId }, select: { timezone: true } })
  if (user) await storeRun(key, run, user.timezone, loadSamples)
}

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
    const { activityDate: startedAt, ...summary } = run
    await storeRun({ userId, source, externalId }, { startedAt, ...summary }, profile.user.timezone, loadSamples)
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

/** The run's own wall clock, wherever it was, in the UTC fields of a Date. */
export const localStart = (run: WeekRun) => new Date(run.startedAt.getTime() + run.startTimeOffsetSeconds * 1000)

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
