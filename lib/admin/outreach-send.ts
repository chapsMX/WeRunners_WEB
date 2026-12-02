// Server-only: sends outreach emails picked in superadmin › Waitlist and logs
// every attempt in outreach_emails. Each recipient's state is checked again
// here (not trusted from the page): whoever no longer fits the email type is
// skipped. One Resend batch call (permissive: a bad address doesn't sink the rest).
import { prisma } from "@/lib/prisma"
import { resend as resendClient } from "@/lib/resend"
import { getWaitlistOverview } from "@/lib/admin-data"
import {
  OUTREACH_FROM,
  OUTREACH_LIMITS,
  OUTREACH_LOCALES,
  OUTREACH_MAX_RECIPIENTS,
  OUTREACH_REPLY_TO,
  OUTREACH_TYPES,
  renderOutreach,
  statusLabel,
  type OutreachLocale,
  type OutreachType,
} from "@/lib/admin/outreach"

type Db = typeof prisma

export const SOLO_CLUB_SLUG = "solo-running-club"

export type SendOutreachInput = {
  entryIds: string[]
  type: OutreachType
  locale: OutreachLocale
  subject: string
  body: string
  senderName: string
}

export type SendOutreachResult =
  /** skipped = no longer fit this email (or lost access); skippedEmails = the ones we can name. */
  | { ok: true; sent: number; failed: number; skipped: number; skippedEmails: string[] }
  | { ok: false; error: "invalid" | "empty" | "tooMany" }

/** Does Solo Running Club exist (and take runners)? Turns on its line in the club step. */
export async function hasSoloClub(db: Db = prisma): Promise<boolean> {
  return Boolean(await db.club.findFirst({ where: { slug: SOLO_CLUB_SLUG, active: true }, select: { id: true } }))
}

export async function sendOutreach(
  input: SendOutreachInput,
  sentById: string,
  deps: { db?: Db; resend?: Pick<typeof resendClient, "batch"> } = {}
): Promise<SendOutreachResult> {
  const db = deps.db ?? prisma
  const resend = deps.resend ?? resendClient

  const ids = [...new Set(Array.isArray(input.entryIds) ? input.entryIds.filter((id) => typeof id === "string") : [])]
  if (
    !OUTREACH_TYPES.includes(input.type) ||
    !OUTREACH_LOCALES.includes(input.locale) ||
    typeof input.subject !== "string" ||
    typeof input.body !== "string" ||
    typeof input.senderName !== "string" ||
    !input.subject.trim() ||
    !input.body.trim() ||
    input.subject.length > OUTREACH_LIMITS.subject ||
    input.body.length > OUTREACH_LIMITS.body ||
    input.senderName.length > OUTREACH_LIMITS.senderName
  )
    return { ok: false, error: "invalid" }
  if (ids.length === 0) return { ok: false, error: "empty" }
  if (ids.length > OUTREACH_MAX_RECIPIENTS) return { ok: false, error: "tooMany" }

  // Fresh state for each picked runner.
  const [{ access }, soloClub] = await Promise.all([getWaitlistOverview(db), hasSoloClub(db)])
  const wanted = new Set(ids)
  const want = input.type === "ACCOUNT_INVITE" ? "NO_ACCOUNT" : "NEEDS_ONBOARDING"
  const rows = access.filter((r) => wanted.has(r.id))
  const eligible = rows.filter((r) => r.status === want)
  const skippedEmails = rows.filter((r) => r.status !== want).map((r) => r.email)
  const skipped = ids.length - eligible.length
  if (eligible.length === 0) return { ok: true, sent: 0, failed: 0, skipped, skippedEmails }

  const options = { locale: input.locale, senderName: input.senderName, soloClub }
  const emails = eligible.map((r) => {
    const recipient = { email: r.email, name: r.account?.name ?? r.name, missingClub: r.missingClub, missingDevice: r.missingDevice }
    return { row: r, recipient, rendered: renderOutreach(input.type, { subject: input.subject, body: input.body }, recipient, options) }
  })

  // Per email: the Resend id, or why it failed.
  const outcome: ({ id: string } | { error: string })[] = []
  try {
    const { data, error } = await resend.batch.send(
      emails.map((e) => ({
        from: OUTREACH_FROM,
        replyTo: OUTREACH_REPLY_TO,
        to: e.recipient.email,
        subject: e.rendered.subject,
        html: e.rendered.html,
        text: e.rendered.text,
        tags: [{ name: "category", value: input.type.toLowerCase() }],
      })),
      { batchValidation: "permissive" }
    )
    if (error || !data) throw new Error(error?.message ?? "No response from Resend")
    // Permissive mode: `data` holds the accepted emails in order, `errors` the rejected indexes.
    const rejected = new Map((data.errors ?? []).map((e) => [e.index, e.message]))
    let next = 0
    emails.forEach((_, i) => {
      const reason = rejected.get(i)
      const id = reason === undefined ? data.data[next++]?.id : undefined
      outcome.push(id ? { id } : { error: reason ?? "No id returned by Resend" })
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.error("[outreach] batch failed:", message)
    emails.forEach(() => outcome.push({ error: message }))
  }

  await db.outreachEmail.createMany({
    data: emails.map((e, i) => {
      const o = outcome[i]
      return {
        waitlistEntryId: e.row.id,
        email: e.recipient.email,
        type: input.type,
        statusAtSend: statusLabel(input.type, e.recipient),
        locale: input.locale,
        subject: e.rendered.subject,
        body: e.rendered.body,
        status: "id" in o ? "SENT" : "FAILED",
        resendId: "id" in o ? o.id : null,
        error: "error" in o ? o.error.slice(0, 1000) : null,
        sentById,
      }
    }),
  })

  const sent = outcome.filter((o) => "id" in o).length
  return { ok: true, sent, failed: outcome.length - sent, skipped, skippedEmails }
}

/** One runner's outreach history, newest first (the panel's drawer). */
export async function getOutreachHistory(waitlistEntryId: string, db: Db = prisma) {
  return db.outreachEmail.findMany({
    where: { waitlistEntryId },
    orderBy: { sentAt: "desc" },
    select: {
      id: true,
      type: true,
      locale: true,
      subject: true,
      body: true,
      status: true,
      error: true,
      sentAt: true,
      sentBy: { select: { name: true } },
    },
  })
}
