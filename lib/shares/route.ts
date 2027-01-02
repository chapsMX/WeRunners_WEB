// What the map draws, from a run's samples. stepsAlong and milestones are ported
// from Running Dashboard (We Runners, Apache-2.0), src/lib/steps.ts.
import type { RunSamples } from "./samples"

/** A run as the map needs it. `path` is its route, thinned, as [lat, lon]. */
export type MapRun = { id: string; sec: number; path: [number, number][] | null }

/** Every step of a run in order: where it fell and at which part of the run's time (0 to 1). */
export type Steps = { lat: Float64Array; lon: Float64Array; at: Float32Array; total: number; real: boolean }

const MAX_PATH = 160
/** More points than this add nothing on screen: past it each one stands for several steps. */
const MAX_STEPS = 60_000

/** Indexes of the samples that have a position. */
const located = ({ t, lat, lon }: RunSamples) => t.flatMap((_, i) => (lat?.[i] != null && lon?.[i] != null ? [i] : []))

export function pathOf(samples: RunSamples | null): [number, number][] | null {
  if (!samples) return null
  const idx = located(samples)
  if (idx.length < 2) return null
  const n = Math.min(MAX_PATH, idx.length)
  return Array.from({ length: n }, (_, i) => {
    const k = idx[Math.round((i * (idx.length - 1)) / (n - 1))]
    return [samples.lat![k]!, samples.lon![k]!]
  })
}

/** Steps per minute over the run, or null if the watch gave no cadence. */
export function cadenceOf(samples: RunSamples): number | null {
  const cad = (samples.ch.cad ?? []).filter((c): c is number => c != null && c > 0)
  return cad.length ? cad.reduce((sum, c) => sum + c, 0) / cad.length : null
}

/** Spreads the run's steps over its route, closer together in time where the cadence was higher. */
export function stepsAlong(samples: RunSamples, seconds: number, meters: number): Steps | null {
  const { t, lat, lon } = samples
  const idx = located(samples)
  if (!lat || !lon || idx.length < 2) return null
  const from = t[idx[0]]
  const span = t[idx[idx.length - 1]] - from
  if (!(span > 0)) return null

  const average = cadenceOf(samples)
  const real = average != null
  const total = Math.max(2, Math.round(real ? (average * seconds) / 60 : meters))
  const n = Math.min(total, MAX_STEPS)
  const sums = [0]
  for (let k = 1; k < idx.length; k++) {
    sums.push(sums[k - 1] + (t[idx[k]] - t[idx[k - 1]]) * (samples.ch.cad?.[idx[k]] ?? average ?? 1))
  }
  const all = sums[sums.length - 1]
  if (!(all > 0)) return null

  const out: Steps = { lat: new Float64Array(n), lon: new Float64Array(n), at: new Float32Array(n), total, real }
  let k = 1
  for (let i = 0; i < n; i++) {
    const v = (i / (n - 1)) * all
    while (k < idx.length - 1 && sums[k] < v) k++
    const a = idx[k - 1], b = idx[k]
    const q = Math.min(1, (v - sums[k - 1]) / (sums[k] - sums[k - 1] || 1))
    out.lat[i] = lat[a]! + (lat[b]! - lat[a]!) * q
    out.lon[i] = lon[a]! + (lon[b]! - lon[a]!) * q
    out.at[i] = (t[a] + (t[b] - t[a]) * q - from) / span
  }
  return out
}

/** Where each whole kilometer or mile falls, as a part of the run's time. Long runs get one every few. */
export function milestones(samples: RunSamples, metersPerUnit: number): { n: number; at: number }[] {
  const { t, dist } = samples
  const idx = located(samples)
  if (idx.length < 2) return []
  const from = t[idx[0]]
  const span = t[idx[idx.length - 1]] - from
  const total = Math.max(0, ...dist.map((d) => d ?? 0))
  const each = [1, 2, 5, 10, 20, 50].find((k) => total / metersPerUnit / k <= 14) ?? 100
  const out: { n: number; at: number }[] = []
  for (let n = each; n * metersPerUnit < total - metersPerUnit * 0.3; n += each) {
    const i = dist.findIndex((d) => d != null && d >= n * metersPerUnit)
    out.push({ n, at: Math.max(0, Math.min(1, (t[i] - from) / span)) })
  }
  return out
}
