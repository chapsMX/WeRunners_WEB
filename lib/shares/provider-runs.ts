// What Shares keeps of a run, read straight from what each provider sends. Only
// for runners who use nothing but Shares (./only); everyone else's runs are
// copied from the app's Activity (./runs). null = not a run, or unusable.
import { RUN_TYPES, type GarminActivitySummary } from "@/lib/garmin/ingest"
import { parseIsoDuration, POLAR_RUN_TYPES, polarStartUtc, type PolarExercise } from "@/lib/polar/ingest"
import { SUUNTO_RUN_TYPES, suuntoStartUtc, type SuuntoGear, type SuuntoWorkout } from "@/lib/suunto/ingest"
import type { RunSummary } from "./runs"

const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null)
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null)

export function readGarminRun(s: Partial<GarminActivitySummary>): RunSummary | null {
  const activityType = RUN_TYPES[s.activityType ?? ""]
  if (!activityType || s.isParent || int(s.startTimeInSeconds) == null) return null
  return {
    startedAt: new Date(s.startTimeInSeconds! * 1000),
    startTimeOffsetSeconds: int(s.startTimeOffsetInSeconds),
    title: text(s.activityName),
    activityType,
    deviceName: text(s.deviceName),
    distanceMeters: int(s.distanceInMeters) ?? 0,
    durationSeconds: int(s.durationInSeconds) ?? 0,
    elevationGainMeters: int(s.totalElevationGainInMeters),
    avgHeartRate: int(s.averageHeartRateInBeatsPerMinute),
  }
}

export function readPolarRun(ex: PolarExercise): RunSummary | null {
  const activityType = POLAR_RUN_TYPES[ex?.detailed_sport_info ?? ex?.sport ?? ""]
  if (!activityType || !ex.id || typeof ex.start_time !== "string") return null
  const startedAt = polarStartUtc(ex.start_time, ex.start_time_utc_offset)
  if (!startedAt) return null
  const offset = int(ex.start_time_utc_offset)
  return {
    startedAt,
    startTimeOffsetSeconds: offset == null ? null : offset * 60,
    title: null,
    activityType,
    deviceName: text(ex.device),
    distanceMeters: int(ex.distance) ?? 0,
    durationSeconds: parseIsoDuration(ex.duration) ?? 0,
    elevationGainMeters: null,
    avgHeartRate: int(ex.heart_rate?.average),
  }
}

export function readSuuntoRun(w: SuuntoWorkout, gear: SuuntoGear | null): RunSummary | null {
  const activityType = SUUNTO_RUN_TYPES[w?.activityId]
  const startedAt = suuntoStartUtc(w?.startTime)
  if (!activityType || !startedAt) return null
  const offset = int(w.timeOffsetInMinutes)
  return {
    startedAt,
    startTimeOffsetSeconds: offset == null ? null : offset * 60,
    title: null,
    activityType,
    deviceName: text(gear?.name)?.slice(0, 120) ?? null,
    distanceMeters: int(w.totalDistance) ?? 0,
    durationSeconds: int(w.totalTime) ?? 0,
    elevationGainMeters: int(w.totalAscent),
    avgHeartRate: int(w.hrdata?.workoutAvgHR) || null, // 0 = no heart rate
  }
}
