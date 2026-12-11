import { NextResponse, after, type NextRequest } from "next/server"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { isValidSuuntoSignature, summarizeSuuntoEvent } from "@/lib/suunto/webhook-auth"
import { processSuuntoEvent } from "@/lib/suunto/events"

// Suunto workout notifications (JSON URL in ApiZone › Notifications).
// Suunto wants a 2xx within 2 s; repeated failures trip a circuit breaker that
// pauses every notification for the app. So: verify X-HMAC-SHA256-Signature
// over the raw body, store the raw event, answer 200, and process it after the
// response (lib/suunto/events: fetches the workout, applies the fairness
// rules). Unknown usernames are stored too and marked processed as such.
// Retries: the daily cron (/api/cron/daily).
export async function POST(request: NextRequest) {
  const raw = await request.text()

  const secret = process.env.SUUNTO_WEBHOOK_SECRET
  if (!secret) {
    console.error("[suunto/webhook] SUUNTO_WEBHOOK_SECRET is not set")
    return new NextResponse("Not configured", { status: 503 })
  }
  if (!isValidSuuntoSignature(raw, request.headers.get("x-hmac-sha256-signature"), secret)) {
    console.warn("[suunto/webhook] rejected: bad signature")
    return new NextResponse("Unauthorized", { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(raw)
  } catch {
    return new NextResponse("Bad request", { status: 400 })
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return new NextResponse("Bad request", { status: 400 })
  }

  const record = payload as Record<string, unknown>
  const event = await prisma.suuntoWebhookEvent.create({
    data: { ...summarizeSuuntoEvent(record), payload: record as Prisma.InputJsonValue },
    select: { id: true },
  })
  after(async () => {
    await processSuuntoEvent(event.id)
  })
  return new NextResponse("OK", { status: 200 })
}
