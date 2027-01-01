// Server-only: Garmin pushes a run twice: its summary ("activities") and its
// samples ("activityDetails"), in any order. Both end up in the same SharesRun.
import { prisma } from "@/lib/prisma"
import { saveSharesRun } from "./runs"
import { packSamples, position, type RunSamples, type Sample } from "./samples"

/** Activity Details sample (Activity API v2.1). Only what we read. */
type GarminSample = {
  startTimeInSeconds?: number
  timerDurationInSeconds?: number
  latitudeInDegree?: number
  longitudeInDegree?: number
  totalDistanceInMeters?: number
  elevationInMeters?: number
  heartRate?: number
  speedMetersPerSecond?: number
  stepsPerMinute?: number
}
type GarminItem = { userId?: string; summaryId?: string; samples?: GarminSample[] }

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null)

export function readGarminSamples(samples: GarminSample[]): RunSamples | null {
  const start = num(samples[0]?.startTimeInSeconds) ?? 0
  return packSamples(
    samples.map((s): Sample => ({
      t: num(s.timerDurationInSeconds) ?? (num(s.startTimeInSeconds) ?? NaN) - start,
      ...position(s.latitudeInDegree, s.longitudeInDegree),
      dist: num(s.totalDistanceInMeters),
      alt: num(s.elevationInMeters),
      hr: num(s.heartRate) || null,
      spd: num(s.speedMetersPerSecond),
      cad: num(s.stepsPerMinute),
    }))
  )
}

/** Every run in a processed Garmin push. Never throws. */
export async function saveSharesGarminRuns(payload: unknown): Promise<void> {
  try {
    const { activities, activityDetails } = (payload ?? {}) as Record<string, unknown>
    const items = [activities, activityDetails].flatMap((list) => (Array.isArray(list) ? (list as GarminItem[]) : []))
    for (const item of items) {
      if (!item?.userId || !item.summaryId) continue
      const conn = await prisma.deviceConnectionGarmin.findFirst({
        where: { garminUserId: item.userId, isActive: true },
        select: { userId: true },
      })
      if (!conn) continue
      const samples = Array.isArray(item.samples) ? item.samples : []
      await saveSharesRun(conn.userId, "GARMIN", String(item.summaryId).replace(/-detail$/, ""), async () =>
        samples.length ? readGarminSamples(samples) : null
      )
    }
  } catch (e) {
    console.error("[shares] garmin runs not saved", e instanceof Error ? e.message : String(e))
  }
}
