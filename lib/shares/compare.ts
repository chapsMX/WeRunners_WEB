// How a run went against the runner's own similar ones: the headline of Shares.
// Same rules as Running Dashboard.

export type PastRun = { startedAt: Date; distanceMeters: number; durationSeconds: number; avgHeartRate: number | null }

export type Headline = "easyFast" | "fast" | "hardFast" | "easy" | "slow" | "hard" | "same" | "longest" | "logged"
export type Comparison = {
  headline: Headline
  /** Against the median of `runs` similar runs; null when there are fewer than three. */
  against: { runs: number; secondsPerMeter: number; heartRate: number | null } | null
}

export const COMPARE_DAYS = 90
const DAY_MS = 86_400_000

function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b)
  const mid = v.length >> 1
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2
}

export function compare(run: PastRun, history: PastRun[]): Comparison {
  const start = run.startedAt.getTime()
  const before = history.filter((r) => {
    const at = r.startedAt.getTime()
    return at < start && at >= start - COMPARE_DAYS * DAY_MS && r.distanceMeters > 0 && r.durationSeconds > 0
  })
  const similar = before.filter((r) => Math.abs(r.distanceMeters - run.distanceMeters) <= run.distanceMeters * 0.2)
  if (similar.length < 3 || run.distanceMeters <= 0 || run.durationSeconds <= 0) {
    const longest = before.length >= 5 && before.every((r) => r.distanceMeters < run.distanceMeters * 0.97)
    return { headline: longest ? "longest" : "logged", against: null }
  }

  const speed = run.distanceMeters / run.durationSeconds
  const usual = median(similar.map((r) => r.distanceMeters / r.durationSeconds))
  const rates = similar.flatMap((r) => (r.avgHeartRate ? [r.avgHeartRate] : []))
  const heartRate = run.avgHeartRate && rates.length >= 3 ? run.avgHeartRate - Math.round(median(rates)) : null
  return {
    headline: headlineOf(speed / usual - 1, heartRate),
    against: { runs: similar.length, secondsPerMeter: 1 / speed - 1 / usual, heartRate },
  }
}

function headlineOf(faster: number, heartRate: number | null): Headline {
  const hr = heartRate ?? 0
  if (Math.abs(faster) < 0.015) return hr >= 5 ? "hard" : "same"
  if (faster > 0) return hr <= -2 ? "easyFast" : hr >= 3 ? "hardFast" : "fast"
  return hr <= -3 ? "easy" : hr >= 3 ? "hard" : "slow"
}
