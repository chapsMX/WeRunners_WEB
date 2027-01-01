import { NextResponse, type NextRequest } from "next/server"
import { processPendingGarminEvents } from "@/lib/garmin/events"
import { processPendingPolarEvents } from "@/lib/polar/events"
import { processPendingSuuntoEvents } from "@/lib/suunto/events"
import { getDailySummary, getOpsHealth, shouldSendDigest } from "@/lib/ops-health"
import { sendOpsDigest } from "@/lib/ops-emails"
import { deleteExpiredSharesRuns } from "@/lib/shares/runs"

// The one daily cron (vercel.json): retry pending Garmin, Polar and Suunto webhook
// events, then email the team the daily report: new runners, runs received and
// anything that needs a look (stuck or failed events, runs flagged for
// implausible pace). A completely quiet day sends nothing. One schedule instead of
// one per provider keeps us within the plan's cron limit.
// It also deletes the Shares runs whose week is over.
// /api/cron/{garmin,polar,suunto}-events stay for manual runs.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 })
  }

  // Sequential: one provider's failure must not skip the other or the email.
  const garmin = await processPendingGarminEvents().catch((e) => {
    console.error("[cron/daily] garmin retry failed:", e)
    return { pending: 0, ok: 0, failed: 0 }
  })
  const polar = await processPendingPolarEvents().catch((e) => {
    console.error("[cron/daily] polar retry failed:", e)
    return { pending: 0, ok: 0, failed: 0 }
  })
  const suunto = await processPendingSuuntoEvents().catch((e) => {
    console.error("[cron/daily] suunto retry failed:", e)
    return { pending: 0, ok: 0, failed: 0 }
  })

  // After the retries, which may still store a run.
  const sharesDeleted = await deleteExpiredSharesRuns().catch((e) => {
    console.error("[cron/daily] shares cleanup failed:", e)
    return null
  })

  const [health, summary] = await Promise.all([getOpsHealth(), getDailySummary()])
  const emailed = shouldSendDigest(health, summary) ? await sendOpsDigest(health, summary, { garmin, polar, suunto }) : false

  return NextResponse.json({
    garmin,
    polar,
    suunto,
    sharesDeleted,
    problems: health.problems.length,
    paceFlags: health.paceFlags.length,
    newUsers: summary.newUsersTotal,
    runs: summary.runs.received,
    emailed,
  })
}
