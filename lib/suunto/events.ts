// Server-only: processes stored Suunto webhook events (SuuntoWebhookEvent).
// The webhook stores the notification and answers 200 (Suunto wants < 2 s);
// processing runs after the response and, for failures, from the daily cron.
// The notification lacks the manual flag, so every run is fetched from
// GET /v3/workouts/{key}. Ingest is idempotent.
import { prisma } from "@/lib/prisma"
import { describeSuuntoError, getWorkout, isWorkoutKey, SuuntoApiError } from "./client"
import { getValidAccessToken } from "./connection"
import { ingestSuuntoWorkout, isSuuntoRun, type SuuntoGear, type SuuntoWorkout } from "./ingest"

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

  const done = async (result: string) => {
    await prisma.suuntoWebhookEvent.update({ where: { id: eventId }, data: { processedAt: new Date(), error: null } })
    console.log("[suunto/events] processed", event.eventType, result)
    return { ok: true, result }
  }

  try {
    const n = event.payload as Notification
    if (n?.type !== "WORKOUT_CREATED") return done(`ignored_${n?.type ?? "unknown"}`)
    const workoutKey = n.workout?.workoutKey
    if (typeof n.username !== "string" || !isWorkoutKey(workoutKey)) return done("invalid")
    // Not a run per the notification → no API call needed.
    if (n.workout?.activityId != null && !isSuuntoRun(n.workout.activityId)) return done("not_running")

    const conn = await prisma.deviceConnectionSuunto.findFirst({ where: { suuntoUsername: n.username, isActive: true } })
    if (!conn) return done("unknown_user")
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
    const outcome = await prisma.$transaction((tx) => ingestSuuntoWorkout(tx, n.username!, workout as SuuntoWorkout, gear), {
      maxWait: 15_000,
      timeout: 30_000,
    })
    return done(outcome.status === "stored" ? (outcome.counts ? "counted" : `excluded_${outcome.reason}`) : `skipped_${outcome.why}`)
  } catch (e) {
    const message = JSON.stringify(describeSuuntoError(e))
    await prisma.suuntoWebhookEvent.update({ where: { id: eventId }, data: { error: message.slice(0, 2000) } })
    console.error("[suunto/events] failed", eventId, message)
    return { ok: false, error: message }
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
