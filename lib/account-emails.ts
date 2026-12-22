// Emails about a deleted account. Server-only. They never throw: the account is
// already gone when they're sent.
import { resend } from "@/lib/resend"
import { accountDeletedHtml, accountDeletedSubject } from "@/emails/accountDeleted"

const FROM = "We Runners <noreply@w3runn3rs.com>"
const TEAM_INBOX = "run@w3runn3rs.com"

export async function sendAccountDeletedEmails(opts: {
  email: string
  name: string | null
  locale: string
  keptRuns: boolean
  pendingProvider: string | null
  /** The club they owned, now without an owner: the team has to assign one. */
  ownedClub: { name: string; slug: string } | null
}): Promise<void> {
  const locale = opts.locale === "es" ? "es" : "en"
  const results = await Promise.allSettled([
    resend.emails.send({
      from: FROM,
      to: opts.email,
      replyTo: TEAM_INBOX,
      subject: accountDeletedSubject(locale),
      html: accountDeletedHtml({ ...opts, locale }),
    }),
    // No personal data: whoever it was asked to be deleted.
    ...(opts.ownedClub
      ? [
          resend.emails.send({
            from: FROM,
            to: TEAM_INBOX,
            subject: `Club without an owner: ${opts.ownedClub.name}`,
            text: [
              `The owner of ${opts.ownedClub.name} deleted their account, so the club has no owner now.`,
              "",
              `Assign a new one: https://app.w3runn3rs.com/clubs/${opts.ownedClub.slug}/manage`,
            ].join("\n"),
          }),
        ]
      : []),
  ])
  for (const r of results) {
    if (r.status === "rejected") console.error("[account-emails] failed:", r.reason)
    else if (r.value.error) console.error("[account-emails] failed:", r.value.error)
  }
}
