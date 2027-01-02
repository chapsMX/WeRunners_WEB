// Numbers and dates of Shares: miles in English, kilometers in Spanish.
// Dates are formatted on the server only, so the browser never writes them differently.

const METERS_PER_MILE = 1609.344
const FEET_PER_METER = 3.28084

const clock = (totalSeconds: number) => {
  const s = Math.round(totalSeconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, "0")
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

export function sharesFormat(locale: string) {
  // Plain "es" is Spain's: decimal comma and 24 h clock.
  const region = locale === "es" ? "es-MX" : "en-US"
  const unit = locale === "en" ? "mi" : "km"
  const per = locale === "en" ? METERS_PER_MILE : 1000
  const number = (value: number, decimals: number) =>
    value.toLocaleString(region, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  // `local` dates carry the runner's wall clock in their UTC fields.
  const date = (local: Date, options: Intl.DateTimeFormatOptions) => local.toLocaleString(region, { timeZone: "UTC", ...options })
  const capital = (text: string) => text[0].toUpperCase() + text.slice(1)
  const heightPer = locale === "en" ? FEET_PER_METER : 1
  return {
    unit,
    /** Meters in one unit. */
    per,
    number,
    clock,
    heightUnit: locale === "en" ? "ft" : "m",
    /** Meters of elevation → feet or meters. */
    toHeight: (meters: number) => meters * heightPer,
    height: (meters: number) => number(meters * heightPer, 0),
    /** m/s → time per unit. */
    paceOf: (speed: number) => (speed > 0.1 ? clock(per / speed) : "–"),
    distance: (meters: number, decimals = 2) => number(meters / per, decimals),
    pace: (meters: number, seconds: number) => (meters > 0 && seconds > 0 ? clock((seconds / meters) * per) : "–"),
    dateLong: (local: Date) => capital(date(local, { weekday: "long", day: "numeric", month: "long", year: "numeric" })),
    dateShort: (local: Date) => date(local, { day: "numeric", month: "short", year: "numeric" }),
    time: (local: Date) => date(local, { hour: "numeric", minute: "2-digit" }),
    dateTime: (local: Date) => capital(date(local, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })),
    dayMonth: (local: Date) => date(local, { day: "numeric", month: "short" }),
    weekday: (local: Date) => date(local, { weekday: "narrow" }),
  }
}

export type SharesFormat = ReturnType<typeof sharesFormat>
