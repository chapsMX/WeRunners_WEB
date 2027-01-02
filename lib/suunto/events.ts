// Server-only: processes stored Suunto webhook events (SuuntoWebhookEvent).
// The webhook stores the notification and answers 200 (Suunto wants < 2 s);
// processing runs after the response and, for failures, from the daily cron.
// The notification lacks the manual flag, so every run is fetched from
// GET /v3/workouts/{key}. Ingest is idempotent. Runs with GPS also get their
// route shape from the FIT (share cards); a route failure never fails the event.
import { prisma } from "@/lib/prisma"
import { describeSuuntoError, getWorkout, getWorkoutFit, isWorkoutKey, SuuntoApiError } from "./client"
import { getValidAccessToken } from "./connection"
import { ingestSuuntoWorkout, isSuuntoRun, SUUNTO_RUN_TYPES, type SuuntoGear, type SuuntoWorkout } from "./ingest"
import { parseFitPoints } from "@/lib/fit"
import { buildRouteShape, saveActivityRoute } from "@/lib/routes"
import { readFitSamples } from "@/lib/shares/fit"
import { isSharesOnly } from "@/lib/shares/only"
import { readSuuntoRun } from "@/lib/shares/provider-runs"
import { saveSharesOnlyRun, saveSharesRun } from "@/lib/shares/runs"

export const MAX_SUUNTO_EVENT_ATTEMPTS = 5

type Notification = {
  type?: string
  username?: string
  workout?: { workoutKey?: string; activityId?: number }
  gear?: SuuntoGear | null
}

export async function processSuuntoEvent(eventId: string): Promise<{ ok: boolean; result?: string; error?: string }> {
  const claimed = await prisma.suuntoWebhookEvent.updateMany({
    where: { id: eventId, processedAt: null, attempts: { lt: MAX_SUUNTO_EVENT_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  })
  if (claimed.count === 0) return { ok: true }
  const event = await prisma.suuntoWebhookEvent.findUnique({ where: { id: eventId }, select: { payload: true, eventType: true } })
  if (!event) return { ok: false, error: "event not found" }

  // Someone who only uses Shares: the run goes there and the notification is emptied.
  let sharesOnly = false
  const done = async (result: string) => {
    await prisma.suuntoWebhookEvent.update({
      where: { id: eventId },
      data: {
        processedAt: new Date(),
        error: null,
        ...(sharesOnly ? { payload: {}, username: null, workoutKey: null } : {}),
      },
    })
    console.log("[suunto/events] processed", event.eventType, result)
    return { ok: true, result }
  }

  try {
    const n = event.payload as Notification
    if (n?.type !== "WORKOUT_CREATED") return done(`ignored_${n?.type ?? "unknown"}`)
    const workoutKey = n.workout?.workoutKey
    if (typeof n.username !== "string" || !isWorkoutKey(workoutKey)) return done("invalid")
    const conn = await prisma.deviceConnectionSuunto.findUnique({ where: { suuntoUsername: n.username } })
    if (conn) sharesOnly = await isSharesOnly(conn.userId)
    // Not a run per the notification → no API call needed.
    if (n.workout?.activityId != null && !isSuuntoRun(n.workout.activityId)) return done("not_running")
    if (!conn?.isActive) return done("unknown_user")
    // null = the runner revoked us in the Suunto App (connection now inactive).
    const accessToken = await getValidAccessToken(prisma, conn)
    if (!accessToken) return done("revoked")

    let workout: unknown
    try {
      workout = await getWorkout(accessToken, workoutKey)
    } catch (e) {
      if (e instanceof SuuntoApiError && e.status === 404) return done("workout_gone")
      throw e
    }
    const gear = n.gear && typeof n.gear === "object" ? n.gear : null
    const loadSamples = async () => {
      const fit = await getWorkoutFit(accessToken, workoutKey)
      return fit && readFitSamples(fit)
    }
    if (sharesOnly) {
      const run = readSuuntoRun(workout as SuuntoWorkout, gear)
      if (!run) return done("skipped_not_running")
      await saveSharesOnlyRun({ userId: conn.userId, source: "SUUNTO", externalId: workoutKey }, run, loadSamples)
      await prisma.deviceConnectionSuunto.update({ where: { id: conn.id }, data: { lastSyncAt: new Date() } })
      return done("shares_only")
    }
    const outcome = await prisma.$transaction((tx) => ingestSuuntoWorkout(tx, n.username!, workout as SuuntoWorkout, gear), {
      maxWait: 15_000,
      timeout: 30_000,
    })
    const result = outcome.status === "stored" ? (outcome.counts ? "counted" : `excluded_${outcome.reason}`) : `skipped_${outcome.why}`
    const w = workout as SuuntoWorkout
    const route = outcome.status === "stored" && hasGps(w) ? await saveSuuntoRoute(accessToken, conn.userId, workoutKey) : null
    if (outcome.status === "stored") {
      await saveSharesRun(conn.userId, "SUUNTO", workoutKey, loadSamples)
    }
    return done(route ? `${result}+${route}` : result)
  } catch (e) {
    const message = JSON.stringify(describeSuuntoError(e))
    await prisma.suuntoWebhookEvent.update({ where: { id: eventId }, data: { error: message.slice(0, 2000) } })
    console.error("[suunto/events] failed", eventId, message)
    return { ok: false, error: message }
  }
}

/** Manual entries and treadmill runs have no GPS track: don't fetch the FIT. */
export function hasGps(w: SuuntoWorkout): boolean {
  return w.isManuallyAdded === false && SUUNTO_RUN_TYPES[w.activityId] !== "TREADMILL"
}

/**
 * Route shape for a stored Suunto run: FIT → GPS points → shape (lib/routes).
 * Never fails the event: the run already counted; the route is a bonus.
 */
export async function saveSuuntoRoute(accessToken: string, userId: string, workoutKey: string): Promise<string> {
  try {
    const activity = await prisma.activity.findUnique({
      where: { userId_source_externalId: { userId, source: "SUUNTO", externalId: workoutKey } },
      select: { id: true },
    })
    if (!activity) return "route_no_activity"
    const fit = await getWorkoutFit(accessToken, workoutKey)
    const shape = fit ? buildRouteShape(parseFitPoints(fit)) : null
    if (!shape) return "route_none"
    await prisma.$transaction((tx) => saveActivityRoute(tx, activity.id, "SUUNTO", shape))
    return "route_saved"
  } catch (e) {
    console.error("[suunto/events] route failed", workoutKey, describeSuuntoError(e))
    return "route_failed"
  }
}

/** Retry anything not processed yet (oldest first). Used by the cron. */
export async function processPendingSuuntoEvents(limit = 50) {
  const pending = await prisma.suuntoWebhookEvent.findMany({
    where: { processedAt: null, attempts: { lt: MAX_SUUNTO_EVENT_ATTEMPTS } },
    orderBy: { receivedAt: "asc" },
    take: limit,
    select: { id: true },
  })
  let ok = 0
  let failed = 0
  for (const { id } of pending) {
    const r = await processSuuntoEvent(id)
    if (r.ok) ok++
    else failed++
  }
  return { pending: pending.length, ok, failed }
}
