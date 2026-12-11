import { NextResponse, type NextRequest } from "next/server"
import { processPendingSuuntoEvents } from "@/lib/suunto/events"

// Manual safety net for Suunto webhook events whose after-response processing
// failed (the daily cron /api/cron/daily runs the same retry).
// `Authorization: Bearer ${CRON_SECRET}`.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 })
  }
  return NextResponse.json(await processPendingSuuntoEvents())
}
