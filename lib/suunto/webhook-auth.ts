// Server-only: Suunto webhook signature and the fields we index from a
// notification. Notes: docs/device-integrations.md › Suunto › Webhooks.
import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * X-HMAC-SHA256-Signature = hex HMAC-SHA256 of the raw body, keyed with the
 * "Notification access secret" (SUUNTO_WEBHOOK_SECRET). Hex compared
 * case-insensitively, in constant time.
 */
export function isValidSuuntoSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")
  const a = Buffer.from(expected, "utf8")
  const b = Buffer.from(signature.trim().toLowerCase(), "utf8")
  return a.length === b.length && timingSafeEqual(a, b)
}

const str = (v: unknown, max = 200) => (typeof v === "string" && v ? v.slice(0, max) : null)

/** Columns of SuuntoWebhookEvent taken from a JSON notification. */
export function summarizeSuuntoEvent(payload: Record<string, unknown>) {
  const workout = payload.workout && typeof payload.workout === "object" ? (payload.workout as Record<string, unknown>) : null
  return {
    eventType: str(payload.type, 64) ?? "unknown",
    username: str(payload.username),
    workoutKey: str(workout?.workoutKey, 64),
  }
}
