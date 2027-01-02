// A made-up week for SharesProfile.demo, to see and tune Shares without waiting
// for real runs. Built on the fly for the current week and never stored.
// The streets are real (demo-routes.json: © OpenStreetMap contributors, ODbL);
// every run on them is invented.
import type { PastRun } from "./compare"
import routes from "./demo-routes.json"
import type { WeekRun } from "./runs"
import { packSamples, type Sample } from "./samples"
import { weekEnd } from "./week"

type Plan = {
  day: number // 0 = Sunday
  hour: number
  minute: number
  route: keyof typeof routes
  meters: number
  /** Seconds per km. */
  pace: number
  kind: "easy" | "long" | "tempo" | "intervals"
  title: string
}

const PLANS: Plan[] = [
  { day: 0, hour: 7, minute: 12, route: "chapultepec", meters: 16_200, pace: 338, kind: "long", title: "Chapultepec 16K" },
  { day: 2, hour: 6, minute: 24, route: "condesa", meters: 8_100, pace: 305, kind: "intervals", title: "Condesa 6 × 800 m" },
  { day: 3, hour: 6, minute: 41, route: "chapultepec", meters: 6_300, pace: 345, kind: "easy", title: "Chapultepec 6K" },
  { day: 5, hour: 6, minute: 8, route: "reforma", meters: 10_050, pace: 296, kind: "tempo", title: "Reforma 10K" },
  { day: 6, hour: 8, minute: 3, route: "condesa", meters: 5_200, pace: 350, kind: "easy", title: "Condesa 5K" },
]

const STEP_SECONDS = 3
const DAY_MS = 86_400_000
const M_PER_DEG = 111_320

/** mulberry32: the same seed draws the same run every time. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const metersBetween = (a: number[], b: number[]) =>
  Math.hypot((a[0] - b[0]) * M_PER_DEG, (a[1] - b[1]) * M_PER_DEG * Math.cos((a[0] * Math.PI) / 180))

function effortAt(kind: Plan["kind"], done: number, meters: number): number {
  if (kind === "tempo") return done > 0.25 && done < 0.8 ? 1.09 : 0.9
  if (kind === "intervals") return done > 0.2 && done < 0.85 ? (meters % 1200 < 800 ? 1.2 : 0.78) : 0.92
  return 0.985 + 0.03 * done
}

function samplesOf(plan: Plan): Sample[] {
  const rand = random(plan.day * 7919 + plan.meters)
  const line: number[][] = routes[plan.route]
  const along = [0]
  for (let i = 1; i < line.length; i++) along.push(along[i - 1] + metersBetween(line[i - 1], line[i]))
  const lap = along[along.length - 1]
  const isLoop = metersBetween(line[0], line[line.length - 1]) < 60
  const hill = plan.route === "chapultepec" ? 11 : 3
  const altitude = (s: number) => {
    const a = (s / lap) * Math.PI * 2
    return 2240 + hill * (Math.sin(a * 2 + 1) + 0.5 * Math.sin(a * 5) + 0.25 * Math.sin(a * 11 + 2))
  }

  const out: Sample[] = []
  const side = (rand() - 0.5) * 5
  let dist = 0, t = 0, hr = 104, wobble = 0, driftLat = 0, driftLon = 0
  while (dist < plan.meters) {
    // Loops go around; the others, out and back.
    let s = dist % (isLoop ? lap : lap * 2)
    const back = s > lap
    if (back) s = lap * 2 - s
    const seg = Math.max(1, along.findIndex((d) => d >= s))
    const a = line[seg - 1], b = line[seg]
    const k = (s - along[seg - 1]) / Math.max(0.1, along[seg] - along[seg - 1])
    const grade = ((altitude(s + 15) - altitude(s - 15)) / 30) * (back ? -1 : 1)
    const done = dist / plan.meters

    wobble = wobble * 0.97 + (rand() - 0.5) * 0.05
    driftLat = driftLat * 0.96 + (rand() - 0.5) * 0.6
    driftLon = driftLon * 0.96 + (rand() - 0.5) * 0.6
    const flat = (1000 / plan.pace) * effortAt(plan.kind, done, dist) * (1 + wobble * 0.35) * Math.min(1, 0.6 + t / 40)
    const spd = flat * (1 - 3.2 * grade)
    hr += (Math.min(188, 62 + 32 * flat + 9 * done) - hr) * 0.045
    out.push({
      t,
      lat: a[0] + (b[0] - a[0]) * k + (driftLat + side) / M_PER_DEG,
      lon: a[1] + (b[1] - a[1]) * k + (driftLon + side) / 105_000,
      dist,
      alt: altitude(s) + (rand() - 0.5) * 0.4,
      hr: Math.round(hr + (rand() - 0.5) * 2),
      spd,
      cad: 158 + 9 * (spd - 2.2) + (rand() - 0.5) * 3,
    })
    t += STEP_SECONDS
    dist += spd * STEP_SECONDS
  }
  return out
}

/** Meters climbed, ignoring changes under 2 m (sensor noise). */
function climbOf(samples: Sample[]): number {
  let up = 0
  let ref = samples[0].alt ?? 0
  for (const { alt } of samples) {
    if (alt == null || Math.abs(alt - ref) < 2) continue
    if (alt > ref) up += alt - ref
    ref = alt
  }
  return Math.round(up)
}

/** The demo runner's week so far, latest run first. There's always a run today if the plan has one. */
export function demoWeek(now: Date, offsetSeconds: number): WeekRun[] {
  const sunday = weekEnd(now, offsetSeconds).getTime() - 7 * DAY_MS
  const today = Math.floor((now.getTime() - sunday) / DAY_MS)
  return PLANS.filter((p) => p.day <= today)
    .map((plan): WeekRun => {
      const samples = samplesOf(plan)
      const end = samples[samples.length - 1]
      const midnight = sunday + plan.day * DAY_MS
      const planned = midnight + (plan.hour * 60 + plan.minute) * 60_000
      const finished = planned + end.t * 1000 <= now.getTime()
      return {
        id: `demo-${plan.day}`,
        source: "GARMIN",
        externalId: `demo-${plan.day}`,
        // Before its usual hour, today's run is moved to midnight.
        startedAt: new Date(finished ? planned : midnight),
        startTimeOffsetSeconds: offsetSeconds,
        title: plan.title,
        activityType: "RUN",
        deviceName: "Forerunner 965",
        distanceMeters: Math.round(end.dist ?? 0),
        durationSeconds: end.t,
        elevationGainMeters: climbOf(samples),
        avgHeartRate: Math.round(samples.reduce((sum, s) => sum + (s.hr ?? 0), 0) / samples.length),
        samples: packSamples(samples),
      }
    })
    .reverse()
}

/** Twelve earlier weeks like this one, a little slower. */
export function demoHistory(now: Date, offsetSeconds: number): PastRun[] {
  const saturday = new Date(weekEnd(now, offsetSeconds).getTime() - 1)
  const rand = random(90)
  const vary = (value: number, part: number) => Math.round(value * (1 + (rand() - 0.5) * part))
  return demoWeek(saturday, offsetSeconds).flatMap((run) =>
    Array.from({ length: 12 }, (_, i) => {
      const distanceMeters = vary(run.distanceMeters, 0.2)
      const pace = (run.durationSeconds / run.distanceMeters) * 1.012
      return {
        startedAt: new Date(run.startedAt.getTime() - (i + 1) * 7 * DAY_MS),
        distanceMeters,
        durationSeconds: vary(distanceMeters * pace, 0.04),
        avgHeartRate: vary((run.avgHeartRate ?? 150) - 3, 0.03),
      }
    })
  )
}
