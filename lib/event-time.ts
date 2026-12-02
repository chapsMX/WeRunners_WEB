// Event dates: stored as a UTC instant + the IANA timezone of the place, shown
// in that timezone (a 9:30 start in CDMX reads 9:30 for everyone). Pure
// helpers on Intl, safe on the client too.

/** Offset of `timeZone` at `instant`, in minutes (CDMX in winter → -360). */
export function tzOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant)
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value)
  const asUtc = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"))
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60_000)
}

/** "2026-12-06T09:30" (wall clock in `timeZone`) → the UTC instant. null if malformed. */
export function zonedToUtc(local: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!m) return null
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
  if (Number.isNaN(guess)) return null
  // Two passes so a DST change between the guess and the answer is handled.
  let utc = guess - tzOffsetMinutes(new Date(guess), timeZone) * 60_000
  utc = guess - tzOffsetMinutes(new Date(utc), timeZone) * 60_000
  return new Date(utc)
}

/** UTC instant → "2026-12-06T09:30" in `timeZone` (for <input type="datetime-local">). */
export function utcToZoned(instant: Date, timeZone: string): string {
  const local = new Date(instant.getTime() + tzOffsetMinutes(instant, timeZone) * 60_000)
  return local.toISOString().slice(0, 16)
}

/** ISO 8601 with the place's offset, for schema.org: "2026-12-06T09:30:00-06:00". */
export function isoWithOffset(instant: Date, timeZone: string): string {
  const offset = tzOffsetMinutes(instant, timeZone)
  const sign = offset < 0 ? "-" : "+"
  const abs = Math.abs(offset)
  const hh = String(Math.floor(abs / 60)).padStart(2, "0")
  const mm = String(abs % 60).padStart(2, "0")
  return `${utcToZoned(instant, timeZone)}:00${sign}${hh}:${mm}`
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value })
    return true
  } catch {
    return false
  }
}

const intlLocale = (locale: string) => (locale === "es" ? "es-MX" : "en-US")

/** "domingo, 6 de diciembre de 2026" / "Sunday, December 6, 2026" in the event's timezone. */
export function formatEventDay(instant: Date, timeZone: string, locale: string): string {
  return instant.toLocaleDateString(intlLocale(locale), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone })
}

/** "9:30 a.m." / "9:30 AM" in the event's timezone. */
export function formatEventTime(instant: Date, timeZone: string, locale: string): string {
  return instant.toLocaleTimeString(intlLocale(locale), { hour: "numeric", minute: "2-digit", timeZone })
}

/** Calendar badge on cards: { month: "DIC", day: "6" }. */
export function eventBadge(instant: Date, timeZone: string, locale: string): { month: string; day: string } {
  const month = instant.toLocaleDateString(intlLocale(locale), { month: "short", timeZone }).replace(".", "").toUpperCase()
  const day = instant.toLocaleDateString(intlLocale(locale), { day: "numeric", timeZone })
  return { month, day }
}
