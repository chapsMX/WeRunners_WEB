// GA4 `first_activity_synced` (activation): which provider recorded the
// runner's first counting run, while the event hasn't been fired yet.

import type { PrismaClient } from "@prisma/client"
import type { DeviceProvider } from "@/lib/analytics"

const PROVIDER: Partial<Record<string, DeviceProvider>> = { GARMIN: "garmin", POLAR: "polar", SUUNTO: "suunto" }

/** Provider of the first counting run, or null (already tracked / no counting run yet). */
export async function firstActivityToTrack(
  db: Pick<PrismaClient, "user" | "activity">,
  userId: string
): Promise<DeviceProvider | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { firstActivityTrackedAt: true } })
  if (!user || user.firstActivityTrackedAt) return null
  const first = await db.activity.findFirst({
    where: { userId, countsForLeaderboard: true },
    orderBy: { createdAt: "asc" },
    select: { source: true },
  })
  return first ? (PROVIDER[first.source] ?? null) : null
}
