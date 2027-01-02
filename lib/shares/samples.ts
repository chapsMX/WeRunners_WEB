// The samples of one run as Shares keeps them: columns of equal length, thinned
// to what a video can show. Every provider ends up in this shape.

/** One reading from the watch. null = not measured. */
export type Sample = {
  /** Seconds on the timer, pauses excluded. */
  t: number
  lat: number | null
  lon: number | null
  /** Meters from the start. */
  dist: number | null
  alt: number | null
  hr: number | null
  /** m/s */
  spd: number | null
  /** Steps per minute, both feet. */
  cad: number | null
}

type Column = (number | null)[]
export type RunSamples = {
  v: 1
  t: number[]
  dist: Column
  /** null = no GPS (treadmill). */
  lat: Column | null
  lon: Column | null
  /** Only the channels the watch recorded. */
  ch: { hr?: Column; alt?: Column; spd?: Column; cad?: Column }
}

const MAX_SAMPLES = 1200
const EARTH_M = 6_371_000
const rad = (d: number) => (d * Math.PI) / 180
const round = (v: number | null, decimals: number) => (v == null ? null : Number(v.toFixed(decimals)))

/** A usable position: providers send 0,0 (or nothing) while there is no fix. */
export function position(lat: unknown, lon: unknown): { lat: number | null; lon: number | null } {
  const ok =
    typeof lat === "number" && typeof lon === "number" &&
    Number.isFinite(lat) && Number.isFinite(lon) &&
    Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)
  return ok ? { lat, lon } : { lat: null, lon: null }
}

function meters(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLon - aLon) / 2) ** 2
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Some recordings carry no distance: measure it along the GPS track. */
function withDistance(samples: Sample[]): Sample[] {
  if (samples.some((s) => s.dist != null)) return samples
  let total = 0
  let last: { lat: number; lon: number } | null = null
  return samples.map((s) => {
    if (s.lat == null || s.lon == null) return s
    if (last) total += meters(last.lat, last.lon, s.lat, s.lon)
    last = { lat: s.lat, lon: s.lon }
    return { ...s, dist: total }
  })
}

/** Raw readings → the stored columns, or null if there's nothing to draw. */
export function packSamples(raw: Sample[]): RunSamples | null {
  // The timer stands still during a pause: keep the first reading of each second.
  const clean: Sample[] = []
  for (const s of raw) {
    if (Number.isFinite(s.t) && s.t >= 0 && (clean.length === 0 || s.t > clean[clean.length - 1].t)) clean.push(s)
  }
  if (clean.length < 2) return null
  const all = withDistance(clean)

  const count = Math.min(all.length, MAX_SAMPLES)
  const pick = Array.from({ length: count }, (_, i) => all[Math.round((i * (all.length - 1)) / (count - 1))])
  const column = (key: Exclude<keyof Sample, "t">, decimals: number): Column => pick.map((s) => round(s[key], decimals))
  const channel = (key: "hr" | "alt" | "spd" | "cad", decimals: number) =>
    all.some((s) => s[key]) ? { [key]: column(key, decimals) } : {}
  const hasGps = pick.filter((s) => s.lat != null).length >= 2

  return {
    v: 1,
    t: pick.map((s) => Math.round(s.t)),
    dist: column("dist", 0),
    lat: hasGps ? column("lat", 6) : null,
    lon: hasGps ? column("lon", 6) : null,
    ch: { ...channel("hr", 0), ...channel("alt", 1), ...channel("spd", 2), ...channel("cad", 0) },
  }
}
