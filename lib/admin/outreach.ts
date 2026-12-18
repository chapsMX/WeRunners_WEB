// Outreach emails from superadmin › Waitlist: default copy, {{variables}} and
// rendering. Pure (no DB, no Resend): the composer uses it for the live
// preview and the server action for the real send, so both match.
//
// The body is plain text with a tiny markup, so it can be edited in a textarea:
//   blank line = new paragraph · **bold** · [text](https://…) · "1. " / "- " lists
//   a paragraph that is only a link ([Create my account →](url)) = the green button.
import { escapeHtml } from "@/emails/escape"
import { darkEmailLayout } from "@/emails/layout"

export const OUTREACH_TYPES = ["ACCOUNT_INVITE", "ONBOARDING_REMINDER"] as const
export type OutreachType = (typeof OUTREACH_TYPES)[number]
export const OUTREACH_LOCALES = ["en", "es"] as const
export type OutreachLocale = (typeof OUTREACH_LOCALES)[number]

export const OUTREACH_FROM = "We Runners <noreply@w3runn3rs.com>"
export const OUTREACH_REPLY_TO = "run@w3runn3rs.com"
export const OUTREACH_COOLDOWN_DAYS = 7
export const OUTREACH_MAX_RECIPIENTS = 100 // Resend batch limit
export const OUTREACH_LIMITS = { subject: 200, body: 10_000, senderName: 60 }

/** Whole days since a date (for "emailed 3 days ago" and the cooldown notice). */
export const daysAgo = (d: Date | string, now = Date.now()) => Math.max(0, Math.floor((now - new Date(d).getTime()) / 86_400_000))

const APP = "https://app.w3runn3rs.com"
export const OUTREACH_URLS = {
  signup: `${APP}/auth/sign-in?mode=signup`,
  // Not onboarded yet → the gate sends them to /onboarding; onboarded → the
  // dashboard shows the "connect your watch" / "pick your club" banners.
  onboarding: `${APP}/dashboard`,
}

/** Who gets the email, as the template sees them. */
export type OutreachRecipient = {
  email: string
  name: string | null
  missingClub: boolean
  missingDevice: boolean
}

export type OutreachOptions = { locale: OutreachLocale; senderName: string; soloClub: boolean }

type Template = { subject: string; body: string }

export const OUTREACH_TEMPLATES: Record<OutreachType, Record<OutreachLocale, Template>> = {
  ACCOUNT_INVITE: {
    en: {
      subject: "Your We Runners access is ready",
      body: `Hi {{firstName}},

You joined the We Runners waitlist a while back and your beta access is now active. The only thing missing is your account.

We Runners is the global hub for running clubs. You pick one club, and every kilometer you run counts toward its spot on the leaderboard.

Setup takes about 3 minutes:

1. Create your account using **{{email}}**. Use this same email so we can recognize your access.
2. Pick your club.
3. Connect your Garmin, Polar or Suunto.

[Create my account →]({{signupUrl}})

Nothing changes with Strava. Keep using it exactly like you do now.

See you on the leaderboard,
{{senderName}}
We Runners`,
    },
    es: {
      subject: "Tu acceso a We Runners ya está listo",
      body: `Hola {{firstName}},

Te anotaste en la waitlist de We Runners y tu acceso a la beta ya está activo. Solo te falta crear tu cuenta.

We Runners es el hub global de clubes de corredores. Eliges un club y cada kilómetro que corres suma a su lugar en el leaderboard.

Te toma unos 3 minutos:

1. Crea tu cuenta con **{{email}}**. Usa este mismo correo para que reconozcamos tu acceso.
2. Elige tu club.
3. Conecta tu Garmin, Polar o Suunto.

[Crear mi cuenta →]({{signupUrl}})

No cambia nada con Strava. Sigue usándolo como siempre.

Nos vemos en el leaderboard,
{{senderName}}
We Runners`,
    },
  },
  ONBOARDING_REMINDER: {
    en: {
      subject: "{{stepSubject}}",
      body: `Hi {{firstName}},

Thanks for creating your We Runners account. You're {{stepCount}} away from your runs counting:

{{stepsBlock}}

[Finish setup →]({{onboardingUrl}})

Heads up: only runs synced after you connect your watch and join a club count toward the leaderboard, so the sooner you're set up, the more you add.

{{senderName}}
We Runners`,
    },
    es: {
      subject: "{{stepSubject}}",
      body: `Hola {{firstName}},

Gracias por crear tu cuenta en We Runners. Te {{stepCount}} para que tus carreras empiecen a sumar:

{{stepsBlock}}

[Terminar configuración →]({{onboardingUrl}})

Ojo: solo cuentan para el leaderboard las carreras que se sincronicen después de conectar tu reloj y unirte a un club. Entre más pronto quedes, más sumas.

{{senderName}}
We Runners`,
    },
  },
}

/** Fixed footer (not editable): why they got it + how to opt out. */
const FOOTER: Record<OutreachType, Record<OutreachLocale, string>> = {
  ACCOUNT_INVITE: {
    en: "You're receiving this because you joined the We Runners waitlist with {{email}}. Not interested? Just reply and we won't email you again.",
    es: "Recibes este correo porque te anotaste en la waitlist de We Runners con {{email}}. ¿No te interesa? Responde este correo y no te volvemos a escribir.",
  },
  ONBOARDING_REMINDER: {
    en: "You're receiving this because you have a We Runners account ({{email}}). Not interested? Just reply and we won't email you again.",
    es: "Recibes este correo porque tienes una cuenta en We Runners ({{email}}). ¿No te interesa? Responde este correo y no te volvemos a escribir.",
  },
}

const STEP_SUBJECT = {
  en: { both: "Finish setting up We Runners", device: "Connect your watch to start counting", club: "Your kilometers need a club" },
  es: { both: "Termina de configurar We Runners", device: "Conecta tu reloj para empezar a sumar", club: "Tus kilómetros necesitan un club" },
}
const STEP_COUNT = { en: ["one step", "two steps"], es: ["falta un paso", "faltan dos pasos"] }
const STEP_CLUB = {
  en: (solo: boolean) =>
    `**Pick your club.** One runner, one club: every kilometer you run goes to it. Choose carefully, because your membership locks for 6 months. If your club isn't on We Runners yet, you can register it${solo ? ", or join Solo Running Club in the meantime (it has no lock, so you can switch as soon as your club shows up)" : ""}.`,
  es: (solo: boolean) =>
    `**Elige tu club.** Un corredor, un club: cada kilómetro que corres suma para él. Elige bien, porque tu membresía queda fija 6 meses. Si tu club todavía no está en We Runners, puedes registrarlo${solo ? ", o unirte mientras a Solo Running Club (no tiene candado: te cambias en cuanto llegue tu club)" : ""}.`,
}
const STEP_DEVICE = {
  en: "**Connect your watch.** We sync with Garmin, Polar and Suunto right now (more coming). Once it's connected, your runs come in automatically every time your watch syncs. No smartwatch? Record your runs with the Polar Beat or Suunto app on your phone (iOS and Android) and connect that account the same way.",
  es: "**Conecta tu reloj.** Por ahora sincronizamos con Garmin, Polar y Suunto (vienen más). Ya conectado, tus carreras llegan solas cada vez que tu reloj sincroniza. ¿No tienes reloj inteligente? Registra tus carreras con la app Polar Beat o la app de Suunto en tu celular (iOS y Android) y conecta esa cuenta de la misma forma.",
}

/** Variables shown in the composer (in this order). */
export const OUTREACH_VARIABLES: Record<OutreachType, string[]> = {
  ACCOUNT_INVITE: ["firstName", "email", "signupUrl", "senderName"],
  ONBOARDING_REMINDER: ["firstName", "email", "onboardingUrl", "senderName", "stepSubject", "stepCount", "stepsBlock"],
}

/** How the recipient stood when the email went out (OutreachEmail.statusAtSend). */
export function statusLabel(type: OutreachType, r: OutreachRecipient): string {
  if (type === "ACCOUNT_INVITE") return "NO_ACCOUNT"
  return `NEEDS_ONBOARDING:${[r.missingClub && "club", r.missingDevice && "device"].filter(Boolean).join("+")}`
}

export function outreachVariables(r: OutreachRecipient, o: OutreachOptions): Record<string, string> {
  const l = o.locale
  const first = r.name?.trim().split(/\s+/)[0] ?? ""
  const steps = [r.missingClub && STEP_CLUB[l](o.soloClub), r.missingDevice && STEP_DEVICE[l]].filter((s): s is string => Boolean(s))
  const variant = r.missingClub && r.missingDevice ? "both" : r.missingClub ? "club" : "device"
  return {
    firstName: first || (l === "en" ? "there" : ""),
    email: r.email,
    signupUrl: OUTREACH_URLS.signup,
    onboardingUrl: OUTREACH_URLS.onboarding,
    senderName: o.senderName.trim() || "Chaps",
    stepSubject: STEP_SUBJECT[l][variant],
    stepCount: STEP_COUNT[l][Math.max(steps.length, 1) - 1],
    stepsBlock: steps.length > 1 ? steps.map((s, i) => `${i + 1}. ${s}`).join("\n") : (steps[0] ?? ""),
  }
}

/** Replaces known {{variables}}; unknown ones stay as typed (the composer flags them). */
export function fillTemplate(template: string, vars: Record<string, string>): string {
  return (
    template
      .replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => (k in vars ? vars[k] : m))
      // Spanish greeting with no name: "Hola ," → "Hola,"
      .replace(/ +,/g, ",")
  )
}

export function unknownVariables(template: string, type: OutreachType): string[] {
  const known = new Set(OUTREACH_VARIABLES[type])
  return [...new Set([...template.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))].filter((k) => !known.has(k))
}

// ── Rendering ───────────────────────────────────────────────

const LINK = /\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g
const ONLY_LINK = /^(?:\*\*)?\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)(?:\*\*)?$/

function inline(text: string): string {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong style="color:#ffffff;">$1</strong>')
    .replace(LINK, '<a href="$2" style="color:#a3e635;">$1</a>')
}

const P = "margin:0 0 16px;font-size:15px;color:#d1d5db;line-height:1.6;"

function button(label: string, href: string): string {
  return `<table cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td>
  <a href="${escapeHtml(href)}" style="display:inline-block;background-color:#a3e635;color:#0a0a0a;font-weight:800;font-size:15px;text-decoration:none;padding:14px 28px;border-radius:999px;">${escapeHtml(label)}</a>
</td></tr></table>`
}

function bodyHtml(body: string): string {
  return body
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split("\n").map((l) => l.trim())
      const only = block.match(ONLY_LINK)
      if (only) return button(only[1], only[2])
      if (lines.every((l) => /^\d+\.\s/.test(l)))
        return `<ol style="${P}padding-left:20px;">${lines.map((l) => `<li style="margin:0 0 8px;">${inline(l.replace(/^\d+\.\s+/, ""))}</li>`).join("")}</ol>`
      if (lines.every((l) => /^[-•]\s/.test(l)))
        return `<ul style="${P}padding-left:20px;">${lines.map((l) => `<li style="margin:0 0 8px;">${inline(l.replace(/^[-•]\s+/, ""))}</li>`).join("")}</ul>`
      return `<p style="${P}">${lines.map(inline).join("<br />")}</p>`
    })
    .join("\n")
}

/** Plain-text version: markup stripped, links as "text: url". */
function bodyText(body: string): string {
  return body.replace(/\*\*(.+?)\*\*/g, "$1").replace(LINK, "$1: $2")
}

export type RenderedOutreach = { subject: string; body: string; html: string; text: string }

/** One recipient's final email, from the (possibly edited) templates. */
export function renderOutreach(
  type: OutreachType,
  templates: Template,
  recipient: OutreachRecipient,
  options: OutreachOptions
): RenderedOutreach {
  const vars = outreachVariables(recipient, options)
  const subject = fillTemplate(templates.subject, vars).replace(/\s+/g, " ").trim()
  const body = fillTemplate(templates.body, vars).trim()
  const footer = fillTemplate(FOOTER[type][options.locale], vars)
  const html = darkEmailLayout({
    title: escapeHtml(subject),
    lang: options.locale,
    bodyHtml: `<div style="text-align:left;">${bodyHtml(body)}</div>`,
    afterCtaHtml: `<p style="margin:24px 0 0;font-size:12px;color:#6b7280;line-height:1.5;">${escapeHtml(footer)}</p>`,
    showSocials: false,
  })
  return { subject, body, html, text: `${bodyText(body)}\n\n—\n${footer}\n` }
}
