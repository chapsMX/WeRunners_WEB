// A run as the video needs it (components/shares/video). Prepared on the server,
// which is the only one that formats dates.
import type { SharesFormat } from "./format"
import { localStart, type WeekRun } from "./runs"
import type { RunSamples } from "./samples"

export type VideoRun = {
  title: string
  /** DEC 31, 2026 */
  day: string
  /** Minutes after midnight. */
  startMinute: number
  /** For the file's name: 2026-12-31. */
  dateKey: string
  meters: number
  seconds: number
  climb: number | null
  heartRate: number | null
  samples: RunSamples
}

const MAX_TITLE = 32

/** null = no route, so there's nothing to draw (treadmill, or the watch sent only a summary). */
export function videoRunOf(run: WeekRun, title: string, format: SharesFormat): VideoRun | null {
  if (!run.samples?.lat || run.distanceMeters <= 0 || run.durationSeconds <= 0) return null
  const start = localStart(run)
  return {
    title: title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 1).trimEnd()}…` : title,
    day: format.dateShort(start).toUpperCase(),
    startMinute: start.getUTCHours() * 60 + start.getUTCMinutes(),
    dateKey: start.toISOString().slice(0, 10),
    meters: run.distanceMeters,
    seconds: run.durationSeconds,
    climb: run.elevationGainMeters,
    heartRate: run.avgHeartRate,
    samples: run.samples,
  }
}
