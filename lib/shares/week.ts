// The Shares week: Sunday to Saturday in the runner's local time. Only here —
// leaderboards keep their own week (Monday, UTC).

const DAY_MS = 86_400_000

/** The Sunday 00:00 (local, returned in UTC) that ends the week `instant` falls in. */
export function weekEnd(instant: Date, offsetSeconds: number): Date {
  const offsetMs = offsetSeconds * 1000
  const local = new Date(instant.getTime() + offsetMs)
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate())
  return new Date(midnight + (7 - local.getUTCDay()) * DAY_MS - offsetMs)
}

/** Seconds east of UTC of a time zone at a given instant. Unknown zone → UTC. */
export function offsetOf(timeZone: string, instant: Date): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23",
      year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    }).formatToParts(instant)
    const n = (type: string) => Number(parts.find((p) => p.type === type)?.value)
    const local = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"))
    return Math.round((local - Math.floor(instant.getTime() / 1000) * 1000) / 1000)
  } catch {
    return 0
  }
}
