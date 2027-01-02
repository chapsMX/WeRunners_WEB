// Server-only: Garmin pushes a run twice: its summary ("activities") and its
// samples ("activityDetails"), in any order. Both end up in the same SharesRun.
import type { GarminActivitySummary } from "@/lib/garmin/ingest"
import { prisma } from "@/lib/prisma"
import { isSharesOnly } from "./only"
import { readGarminRun } from "./provider-runs"
import { saveSharesOnlyRun, saveSharesRun } from "./runs"
import { packSamples, position, type RunSamples, type Sample } from "./samples"

/** Activity Details sample (Activity API v2.1). Only what we read. */
type GarminSample = {
  startTimeInSeconds?: number
  timerDurationInSeconds?: number
  latitudeInDegree?: number
  longitudeInDegree?: number
  totalDistanceInMeters?: number
  elevationInMeters?: number
  heartRate?: number
  speedMetersPerSecond?: number
  stepsPerMinute?: number
}
type GarminItem = Partial<GarminActivitySummary> & { summary?: Partial<GarminActivitySummary>; samples?: GarminSample[] }

/** Both pushes of a run share it: the details add a suffix. */
const externalIdOf = (item: GarminItem) => String(item.summaryId).replace(/-detail$/, "")
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null)

export function readGarminSamples(samples: GarminSample[]): RunSamples | null {
  const start = num(samples[0]?.startTimeInSeconds) ?? 0
  return packSamples(
    samples.map((s): Sample => ({
      t: num(s.timerDurationInSeconds) ?? (num(s.startTimeInSeconds) ?? NaN) - start,
      ...position(s.latitudeInDegree, s.longitudeInDegree),
      dist: num(s.totalDistanceInMeters),
      alt: num(s.elevationInMeters),
      hr: num(s.heartRate) || null,
      spd: num(s.speedMetersPerSecond),
      cad: num(s.stepsPerMinute),
    }))
  )
}

/** Every run in a processed Garmin push. Never throws. */
export async function saveSharesGarminRuns(payload: unknown): Promise<void> {
  try {
    const { activities, activityDetails } = (payload ?? {}) as Record<string, unknown>
    const items = [activities, activityDetails].flatMap((list) => (Array.isArray(list) ? (list as GarminItem[]) : []))
    for (const item of items) {
      if (!item?.userId || !item.summaryId) continue
      const conn = await prisma.deviceConnectionGarmin.findFirst({
        where: { garminUserId: item.userId, isActive: true },
        select: { userId: true },
      })
      if (!conn) continue
      const samples = Array.isArray(item.samples) ? item.samples : []
      await saveSharesRun(conn.userId, "GARMIN", externalIdOf(item), async () =>
        samples.length ? readGarminSamples(samples) : null
      )
    }
  } catch (e) {
    console.error("[shares] garmin runs not saved", e instanceof Error ? e.message : String(e))
  }
}

const RUN_KEYS = ["activities", "activityDetails"]

/**
 * Takes the runs of runners who only use Shares out of a push (Garmin can batch
 * several runners): `rest` is what the app processes and keeps, `own` goes to
 * saveSharesOnlyGarminRuns and is not kept anywhere else. After they disconnect,
 * a late run is taken out too, and dropped.
 */
export async function splitSharesOnly(payload: unknown): Promise<{ rest: unknown; own: { userId: string; item: GarminItem }[] }> {
  const lists = Object.entries((payload ?? {}) as Record<string, unknown>).filter(
    (entry): entry is [string, GarminItem[]] => RUN_KEYS.includes(entry[0]) && Array.isArray(entry[1])
  )
  const garminIds = [...new Set(lists.flatMap(([, items]) => items.map((i) => i?.userId)).filter((id) => typeof id === "string"))]
  const owners = new Map<string, { userId: string; isActive: boolean }>()
  for (const garminUserId of garminIds) {
    const conn = await prisma.deviceConnectionGarmin.findUnique({ where: { garminUserId }, select: { userId: true, isActive: true } })
    if (conn && (await isSharesOnly(conn.userId))) owners.set(garminUserId, conn)
  }
  if (owners.size === 0) return { rest: payload, own: [] }

  const rest = { ...(payload as Record<string, unknown>) }
  const own: { userId: string; item: GarminItem }[] = []
  for (const [key, items] of lists) {
    const others = items.filter((item) => {
      const owner = owners.get(item?.userId ?? "")
      if (owner?.isActive) own.push({ userId: owner.userId, item })
      return !owner
    })
    if (others.length > 0) rest[key] = others
    else delete rest[key]
  }
  return { rest, own }
}

/** Throws if a run couldn't be stored: nothing else has it. */
export async function saveSharesOnlyGarminRuns(own: { userId: string; item: GarminItem }[]): Promise<void> {
  for (const { userId, item } of own) {
    if (!item.summaryId) continue
    const run = readGarminRun(item.summary ?? item)
    if (!run) continue
    const samples = Array.isArray(item.samples) ? item.samples : []
    await saveSharesOnlyRun({ userId, source: "GARMIN", externalId: externalIdOf(item) }, run, async () =>
      samples.length ? readGarminSamples(samples) : null
    )
    await prisma.deviceConnectionGarmin.updateMany({ where: { userId }, data: { lastSyncAt: new Date() } })
  }
}
