// Event submission emails (server-only). Plain text, like the club request
// emails. They never throw: a failed email is logged, the action still counts.
import { resend } from "@/lib/resend"

const FROM = "We Runners <noreply@w3runn3rs.com>"
const TEAM_INBOX = "run@w3runn3rs.com"
const ADMIN_URL = "https://app.w3runn3rs.com/admin/events"
const WWW = "https://www.w3runn3rs.com"
const MY_EVENTS = "https://app.w3runn3rs.com/my-events"

type Submitter = { email: string; name: string; locale?: string | null }
type EventInfo = { id: string; title: string; slug: string; city: string; language: string; startsAt: Date; timezone: string }

async function send(opts: { to: string; subject: string; text: string; replyTo?: string }, tag: string): Promise<boolean> {
  try {
    const { error } = await resend.emails.send({ from: FROM, ...opts })
    if (error) {
      console.error(`[event-emails] ${tag} failed:`, error)
      return false
    }
    return true
  } catch (e) {
    console.error(`[event-emails] ${tag} failed:`, e)
    return false
  }
}

const isEs = (s: Submitter) => (s.locale ?? "es") !== "en"
const when = (e: EventInfo, es: boolean) =>
  e.startsAt.toLocaleString(es ? "es-MX" : "en-US", { dateStyle: "full", timeStyle: "short", timeZone: e.timezone })
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name

/** New submission: heads-up to the team inbox + "we got it" to the runner. */
export async function sendEventSubmittedEmails(event: EventInfo, submitter: Submitter): Promise<boolean> {
  const team = [
    `New event to review: ${event.title}`,
    "",
    `When: ${when(event, false)} (${event.timezone})`,
    `City: ${event.city}`,
    `Proposed by: ${submitter.name} <${submitter.email}>`,
    "",
    `Review it: ${ADMIN_URL}/${event.id}`,
  ].join("\n")

  const es = isEs(submitter)
  const runner = es
    ? [
        `Hola, ${firstName(submitter.name)}:`,
        "",
        `Recibimos tu evento "${event.title}". Lo revisamos y te avisamos por correo en cuanto esté publicado.`,
        "",
        `Puedes ver el estado de tus eventos aquí: ${MY_EVENTS}`,
        "",
        "Gracias por mover a la comunidad.",
        "We Runners",
      ]
    : [
        `Hi ${firstName(submitter.name)},`,
        "",
        `We got your event "${event.title}". We'll review it and email you as soon as it's live.`,
        "",
        `You can check the status of your events here: ${MY_EVENTS}`,
        "",
        "Thanks for getting people out the door.",
        "We Runners",
      ]

  const results = await Promise.all([
    send({ to: TEAM_INBOX, replyTo: submitter.email, subject: `New event to review: ${event.title}`, text: team }, "team"),
    send(
      {
        to: submitter.email,
        subject: es ? `Recibimos tu evento: ${event.title}` : `We got your event: ${event.title}`,
        text: runner.join("\n"),
      },
      "submitted"
    ),
  ])
  return results.every(Boolean)
}

/** Admin decision on a runner's event. */
export function sendEventDecisionEmail(
  event: EventInfo,
  submitter: Submitter,
  decision: "APPROVED" | "REJECTED",
  reason: string | null
): Promise<boolean> {
  const es = isEs(submitter)
  const url = `${WWW}/${event.language}/events/${event.slug}`
  const hi = es ? `Hola, ${firstName(submitter.name)}:` : `Hi ${firstName(submitter.name)},`
  const lines =
    decision === "APPROVED"
      ? es
        ? [hi, "", `Tu evento "${event.title}" ya está publicado en We Runners:`, url, "", "Compártelo con tu gente.", "We Runners"]
        : [hi, "", `Your event "${event.title}" is live on We Runners:`, url, "", "Share it with your crew.", "We Runners"]
      : es
        ? [
            hi,
            "",
            `Revisamos tu evento "${event.title}" y esta vez no lo publicamos.`,
            ...(reason ? ["", `Motivo: ${reason}`] : []),
            "",
            `Si lo ajustas, puedes proponerlo de nuevo: ${MY_EVENTS}/new`,
            "¿Dudas? Responde a run@w3runn3rs.com.",
            "We Runners",
          ]
        : [
            hi,
            "",
            `We reviewed your event "${event.title}" and didn't publish it this time.`,
            ...(reason ? ["", `Reason: ${reason}`] : []),
            "",
            `If you adjust it, you can propose it again: ${MY_EVENTS}/new`,
            "Questions? Write to run@w3runn3rs.com.",
            "We Runners",
          ]
  const subject =
    decision === "APPROVED"
      ? es
        ? `Tu evento está publicado: ${event.title}`
        : `Your event is live: ${event.title}`
      : es
        ? `Sobre tu evento: ${event.title}`
        : `About your event: ${event.title}`
  return send({ to: submitter.email, subject, text: lines.join("\n") }, `decision ${decision}`)
}
