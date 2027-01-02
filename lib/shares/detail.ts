// What the run page shows, worked out from a run's samples: splits, best
// stretches and smoothed channels. Ported from Running Dashboard (We Runners,
// Apache-2.0), server/detail.ts and src/lib/stats.ts.
import type { RunSamples } from "./samples"

export type Channel = "spd" | "hr" | "alt" | "cad"
/** In the order they are shown. */
export const CHANNELS: Channel[] = ["spd", "hr", "alt", "cad"]

type Column = (number | null)[]
export type Split = { dist: number; sec: number; hr: number | null; up: number | null }
export type Effort = { meters: number; sec: number; from: number }

/** Mile, half and marathon in whole meters. */
export const EFFORT_METERS = [400, 1000, 1609, 5000, 10_000, 21_098, 42_195] as const

type Row = { t: number; dist: number; hr: number | null; alt: number | null; spd: number | null }

/** The samples that know how far they were. Distance never goes back. */
function rowsOf({ t, dist, ch }: RunSamples): Row[] {
  const rows: Row[] = []
  t.forEach((time, i) => {
    const d = dist[i]
    if (d == null || (rows.length > 0 && d < rows[rows.length - 1].dist)) return
    rows.push({ t: time, dist: d, hr: ch.hr?.[i] ?? null, alt: ch.alt?.[i] ?? null, spd: ch.spd?.[i] ?? null })
  })
  return rows
}

/** Timer time at which `d` meters were reached, interpolated between samples. */
function crossing(rows: Row[], i: number, d: number): number {
  const a = rows[i - 1], b = rows[i]
  const span = b.dist - a.dist
  return a.t + (span > 0 ? (d - a.dist) / span : 1) * (b.t - a.t)
}

/** Meters climbed and descended. Changes under 2 m are sensor noise, not a hill. */
function hills(alts: Column): { up: number; down: number } | null {
  const known = alts.filter((a): a is number => a != null)
  if (!known.length) return null
  let up = 0, down = 0, ref = known[0]
  for (const alt of known) {
    if (Math.abs(alt - ref) < 2) continue
    if (alt > ref) up += alt - ref
    else down += ref - alt
    ref = alt
  }
  return { up: Math.round(up), down: Math.round(down) }
}

export const climbOf = (samples: RunSamples) => hills(samples.ch.alt ?? [])?.up ?? null
export const descentOf = (samples: RunSamples) => hills(samples.ch.alt ?? [])?.down ?? null
export const maxHeartRateOf = (samples: RunSamples) =>
  samples.ch.hr?.reduce<number | null>((max, hr) => (hr != null && hr > (max ?? 0) ? hr : max), null) ?? null

/** One split per `unit` meters, and what was left at the end. */
export function splitsOf(samples: RunSamples, unit: number): Split[] {
  const rows = rowsOf(samples)
  const out: Split[] = []
  if (rows.length < 2) return out
  let from = 0, t0 = rows[0].t, d0 = rows[0].dist
  const close = (i: number, t: number, d: number) => {
    const part = rows.slice(from, i + 1)
    const hrs = part.flatMap((r) => (r.hr ? [r.hr] : []))
    out.push({
      dist: d - d0,
      sec: t - t0,
      hr: hrs.length ? Math.round(hrs.reduce((sum, hr) => sum + hr, 0) / hrs.length) : null,
      up: hills(part.map((r) => r.alt))?.up ?? null,
    })
    from = i
    t0 = t
    d0 = d
  }
  for (let i = 1; i < rows.length; i++) while (rows[i].dist >= d0 + unit) close(i, crossing(rows, i, d0 + unit), d0 + unit)
  const end = rows[rows.length - 1]
  if (end.dist - d0 > 20) close(rows.length - 1, end.t, end.dist)
  return out
}

/** Counts the GPS jumps up to each sample: ten seconds far faster than this runner was going. */
function jumpsOf(rows: Row[]): number[] {
  const speeds = rows.flatMap((r) => (r.spd != null && r.spd > 0.5 ? [r.spd] : [])).sort((a, b) => a - b)
  const limit = Math.max(6.5, 2 * (speeds[speeds.length >> 1] ?? 0))
  let from = 0, count = 0
  return rows.map((row, i) => {
    while (from < i - 1 && row.t - rows[from + 1].t >= 10) from++
    const d = row.dist - rows[from].dist
    if (d > 60 && d / Math.max(1, row.t - rows[from].t) > limit) count++
    return count
  })
}

/** The fastest stretch of each distance the run is long enough for. */
export function effortsOf(samples: RunSamples): Effort[] {
  const rows = rowsOf(samples)
  if (rows.length < 2) return []
  const jumps = jumpsOf(rows)
  // The readings half a minute before and after a jump are off too.
  const margin = Math.ceil((30 * rows.length) / Math.max(1, rows[rows.length - 1].t - rows[0].t))
  return EFFORT_METERS.flatMap((meters) => {
    let best: Effort | null = null
    for (let i = 0, j = 1; i < rows.length; i++) {
      while (j < rows.length && rows[j].dist < rows[i].dist + meters) j++
      if (j >= rows.length) break
      if (jumps[Math.min(rows.length - 1, j + margin)] !== jumps[Math.max(0, i - margin)]) continue
      const sec = crossing(rows, j, rows[i].dist + meters) - rows[i].t
      if (sec > 0 && (!best || sec < best.sec)) best = { meters, sec, from: rows[i].dist }
    }
    return best ? [best] : []
  })
}

/** Readings to each side that are averaged. Speed from GPS is too jumpy to read otherwise. */
const SMOOTH: Record<Channel, number> = { spd: 6, hr: 0, alt: 0, cad: 4 }

/** A channel ready to draw, or null if the watch didn't record it. */
export function channelOf(samples: RunSamples, name: Channel): Column | null {
  const values = samples.ch[name]
  const half = SMOOTH[name]
  if (!values?.some((v) => v != null)) return null
  if (!half) return values
  return values.map((value, i) => {
    if (value == null) return null
    const near = values.slice(Math.max(0, i - half), i + half + 1).filter((v): v is number => v != null)
    return near.reduce((sum, v) => sum + v, 0) / near.length
  })
}

export function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.max(0, Math.min(sorted.length - 1, Math.round(q * (sorted.length - 1))))]
}

/** The sample nearest to a timer second. */
export function indexAt(t: number[], time: number): number {
  let lo = 0, hi = t.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (t[mid] <= time) lo = mid
    else hi = mid
  }
  return time - t[lo] < t[hi] - time ? lo : hi
}

/** Low to high. Lightness rises at every step, so it still reads without color vision. */
export const RAMP = ["#6c9bff", "#2fb6ea", "#2fd3a0", "#63f807", "#e6ff8f"]
const STOPS = RAMP.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)))
const NO_DATA: [number, number, number] = [111, 134, 181]

/** A color per sample. The extremes are trimmed so one stop at a light doesn't flatten the rest. */
export function heatOf(values: Column): { lo: number; hi: number; rgb: [number, number, number][] } {
  const known = values.filter((v): v is number => v != null)
  const lo = quantile(known, 0.05), hi = quantile(known, 0.95)
  const rgb = values.map((value): [number, number, number] => {
    if (value == null) return NO_DATA
    const x = (hi > lo ? Math.max(0, Math.min(1, (value - lo) / (hi - lo))) : 0.5) * (STOPS.length - 1)
    const i = Math.min(STOPS.length - 2, Math.floor(x))
    const [r, g, b] = STOPS[i].map((v, c) => v + (STOPS[i + 1][c] - v) * (x - i))
    return [r, g, b]
  })
  return { lo, hi, rgb }
}
