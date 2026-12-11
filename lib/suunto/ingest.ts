// Server-only: turns a Suunto workout into our data, applying the shared
// fairness rules (lib/activity-fairness). Takes a transaction client.
// Rules found with real payloads (docs/device-integrations.md › Suunto):
// the webhook has no manual flag and phone recordings carry no `gear`, so the
// workout JSON (GET /v3/workouts/{key}) decides: isManuallyAdded → MANUAL,
// isEdited → EDITED. Workouts pushed in by other apps can't be told apart yet.
import type { ActivityType, ExclusionReason, Prisma } from "@prisma/client"
import { decideFairness } from "@/lib/activity-fairness"
import { newShortId } from "@/lib/short-id"

type Tx = Prisma.TransactionClient

/**
 * Suunto App activityId → our type (Activities.pdf). Only these are stored.
 * Out on purpose: orienteering (60, decided 2026-12-10), multisport/triathlon
 * (68/74/93), walking, hiking and everything else.
 */
export const SUUNTO_RUN_TYPES: Record<number, ActivityType> = {
  1: "RUN", // Running
  22: "TRAIL", // Trail running
  53: "TREADMILL", // Treadmill: indoor counts the same as GPS
  59: "RUN", // Track and field
  103: "RUN", // Track running (newer watches)
  115: "TRAIL", // Vertical running (newer watches)
}

export const isSuuntoRun = (activityId: unknown) => typeof activityId === "number" && activityId in SUUNTO_RUN_TYPES

/** Subset of the workout JSON we use (GET /v3/workouts/{key} › payload). */
export type SuuntoWorkout = {
  workoutKey: string
  activityId: number
  startTime: number // epoch ms (seconds tolerated)
  totalTime?: number // s (moving)
  totalDistance?: number // m
  totalAscent?: number // m
  totalDescent?: number // m
  energyConsumption?: number // kcal
  hrdata?: { workoutAvgHR?: number; workoutMaxHR?: number }
  cadence?: { avg?: number }
  startPosition?: { x?: number; y?: number } // x = lng, y = lat
  timeOffsetInMinutes?: number
  isManuallyAdded?: boolean
  isEdited?: boolean
  workoutName?: string
}

/** Device block of the webhook notification (only sent for some recordings). */
export type SuuntoGear = { manufacturer?: string | null; name?: string | null; productType?: string | null }

export type SuuntoOutcome =
  | { status: "stored"; counts: boolean; reason: ExclusionReason | null }
  | { status: "skipped"; why: "unknown_user" | "not_running" | "invalid" }

const int = (n: number | undefined | null) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n) : null)
/** Suunto sends 0 when there is no heart rate / cadence. */
const positive = (n: number | undefined | null) => {
  const v = int(n)
  return v && v > 0 ? v : null
}
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 120) : null)

/** startTime is epoch ms (confirmed); tolerate seconds just in case. */
export function suuntoStartUtc(startTime: unknown): Date | null {
  if (typeof startTime !== "number" || !Number.isFinite(startTime) || startTime <= 0) return null
  return new Date(startTime > 1e12 ? startTime : startTime * 1000)
}

const coord = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max && v !== 0 ? v : null)

export async function ingestSuuntoWorkout(
  tx: Tx,
  suuntoUsername: string,
  w: SuuntoWorkout,
  gear: SuuntoGear | null
): Promise<SuuntoOutcome> {
  if (!w || typeof w.workoutKey !== "string" || !w.workoutKey) return { status: "skipped", why: "invalid" }
  const activityType = SUUNTO_RUN_TYPES[w.activityId]
  if (!activityType) return { status: "skipped", why: "not_running" }
  const activityDate = suuntoStartUtc(w.startTime)
  if (!activityDate) return { status: "skipped", why: "invalid" }

  const conn = await tx.deviceConnectionSuunto.findFirst({
    where: { suuntoUsername, isActive: true },
    select: { id: true, userId: true },
  })
  if (!conn) return { status: "skipped", why: "unknown_user" }

  const userId = conn.userId
  const externalId = w.workoutKey
  const distanceMeters = int(w.totalDistance) ?? 0
  const durationSeconds = int(w.totalTime) ?? 0
  const avgPaceSecPerKm =
    distanceMeters > 0 && durationSeconds > 0 ? Math.round(durationSeconds / (distanceMeters / 1000)) : null
  const deviceName = text(gear?.name)
  // Fail-closed: only an explicit `isManuallyAdded: false` is a recording.
  const isManual = w.isManuallyAdded !== false
  const isEdited = w.isEdited === true

  const { countsForLeaderboard, reason, clubId } = await decideFairness(tx, {
    source: "SUUNTO",
    userId,
    externalId,
    activityDate,
    deviceName,
    isManual,
    isWebUpload: false,
    isEdited,
    avgPaceSecPerKm,
  })

  const data = {
    clubId,
    distanceMeters,
    durationSeconds,
    elevationGainMeters: int(w.totalAscent),
    elevationLossMeters: int(w.totalDescent),
    activityDate,
    activityType,
    avgPaceSecPerKm,
    avgHeartRate: positive(w.hrdata?.workoutAvgHR),
    maxHeartRate: positive(w.hrdata?.workoutMaxHR),
    avgCadence: positive(w.cadence?.avg),
    calories: positive(w.energyConsumption),
    providerActivityType: String(w.activityId),
    startTimeOffsetSeconds: typeof w.timeOffsetInMinutes === "number" ? Math.round(w.timeOffsetInMinutes * 60) : null,
    deviceName,
    isManual,
    isWebUpload: false,
    countsForLeaderboard,
    exclusionReason: reason,
    startLat: coord(w.startPosition?.y, 90),
    startLng: coord(w.startPosition?.x, 180),
  }

  // Suunto may notify again for the same workout → upsert.
  const activity = await tx.activity.upsert({
    where: { userId_source_externalId: { userId, source: "SUUNTO", externalId } },
    create: { userId, source: "SUUNTO", externalId, shortId: newShortId(), ...data },
    update: data,
    select: { id: true },
  })
  const raw = {
    suuntoUsername,
    activityTypeId: w.activityId,
    startTime: activityDate,
    gearName: text(gear?.name),
    gearManufacturer: text(gear?.manufacturer),
    gearProductType: text(gear?.productType),
    raw: { workout: w, gear } as unknown as Prisma.InputJsonValue,
    activityId: activity.id,
  }
  await tx.suuntoActivity.upsert({
    where: { workoutKey: externalId },
    create: { workoutKey: externalId, ...raw },
    update: raw,
  })
  await tx.deviceConnectionSuunto.update({ where: { id: conn.id }, data: { lastSyncAt: new Date() } })
  return { status: "stored", counts: countsForLeaderboard, reason }
}
