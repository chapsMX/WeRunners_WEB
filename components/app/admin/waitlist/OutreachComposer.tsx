"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import type { AccessRow } from "@/lib/admin-data"
import {
  OUTREACH_COOLDOWN_DAYS,
  OUTREACH_LIMITS,
  OUTREACH_TEMPLATES,
  OUTREACH_VARIABLES,
  daysAgo,
  renderOutreach,
  unknownVariables,
  type OutreachLocale,
  type OutreachType,
} from "@/lib/admin/outreach"
import { sendOutreachAction } from "@/app/(app)/(protected)/(onboarded)/admin/waitlist/actions"

const input =
  "mt-1 w-full border border-line bg-surface-alt/40 px-3 py-2 text-sm text-foreground placeholder:text-muted/50 focus:border-brand-green focus:outline-none"
const label = "block text-xs font-semibold uppercase tracking-wide text-muted"
const smallBtn =
  "border border-line px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-brand-green hover:text-brand-green disabled:opacity-40"

/** Recipients' common language (account locale), else English. */
function defaultLocale(rows: AccessRow[]): OutreachLocale {
  const locales = new Set(rows.map((r) => (r.account?.locale === "es" ? "es" : "en")))
  return locales.size === 1 && locales.has("es") ? "es" : "en"
}

/**
 * Modal to write and send one outreach email to the picked runners. The
 * template comes from the tab; subject and message are editable, the preview
 * renders each recipient's final email (same code the server sends with).
 */
export function OutreachComposer({
  type,
  recipients,
  soloClub,
  onClose,
}: {
  type: OutreachType
  recipients: AccessRow[]
  soloClub: boolean
  onClose: (resultMessage?: string) => void
}) {
  const t = useTranslations("clubAdmin.waitlist")
  const router = useRouter()
  const [locale, setLocale] = useState<OutreachLocale>(() => defaultLocale(recipients))
  const [subject, setSubject] = useState(() => OUTREACH_TEMPLATES[type][locale].subject)
  const [body, setBody] = useState(() => OUTREACH_TEMPLATES[type][locale].body)
  const [senderName, setSenderName] = useState("Chaps")
  const [index, setIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [sending, startSending] = useTransition()

  const isDefault = (l: OutreachLocale) => subject === OUTREACH_TEMPLATES[type][l].subject && body === OUTREACH_TEMPLATES[type][l].body
  const loadTemplate = (l: OutreachLocale) => {
    setSubject(OUTREACH_TEMPLATES[type][l].subject)
    setBody(OUTREACH_TEMPLATES[type][l].body)
  }
  const switchLocale = (l: OutreachLocale) => {
    if (l === locale) return
    // Untouched text follows the language; edited text only on confirmation.
    if (isDefault(locale) || confirm(t("composer.resetConfirm"))) loadTemplate(l)
    setLocale(l)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !sending && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose, sending])

  const current = recipients[Math.min(index, recipients.length - 1)]
  const preview = useMemo(
    () =>
      renderOutreach(
        type,
        { subject, body },
        { email: current.email, name: current.account?.name ?? current.name, missingClub: current.missingClub, missingDevice: current.missingDevice },
        { locale, senderName, soloClub }
      ),
    [type, subject, body, current, locale, senderName, soloClub]
  )
  const unknown = unknownVariables(`${subject}\n${body}`, type)
  const recent = recipients.filter((r) => r.outreach.last && daysAgo(r.outreach.last.sentAt) < OUTREACH_COOLDOWN_DAYS)

  function send() {
    setError(null)
    startSending(async () => {
      try {
        const res = await sendOutreachAction({ entryIds: recipients.map((r) => r.id), type, locale, subject, body, senderName })
        if (!res.ok) {
          setError(t(`errors.${res.error}`))
          return
        }
        const parts = [t("result", { sent: res.sent, failed: res.failed })]
        if (res.skipped > 0) parts.push(t("resultSkipped", { count: res.skipped, emails: res.skippedEmails.join(", ") || "—" }))
        router.refresh()
        onClose(parts.join(" · "))
      } catch {
        setError(t("errors.network"))
      }
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8" role="dialog" aria-modal="true">
      <div className="w-full max-w-6xl border border-line bg-background">
        <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-green">{t(`outreachType.${type}`)}</p>
            <h2 className="text-lg font-bold text-foreground">{t("composer.recipients", { count: recipients.length })}</h2>
          </div>
          <p className="ml-auto text-xs text-muted">{t("composer.from")}</p>
        </header>

        <div className="grid gap-6 p-5 lg:grid-cols-2">
          {/* Editor */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <span className={label}>{t("composer.language")}</span>
                <div className="mt-1 flex">
                  {(["en", "es"] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => switchLocale(l)}
                      className={`border px-3 py-1.5 text-sm font-semibold ${locale === l ? "border-brand-green bg-brand-green text-brand-navy" : "border-line text-foreground hover:border-brand-green"}`}
                    >
                      {l.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <div className="min-w-[140px] flex-1">
                <label htmlFor="oc-sender" className={label}>
                  {t("composer.senderName")}
                </label>
                <input id="oc-sender" value={senderName} maxLength={OUTREACH_LIMITS.senderName} onChange={(e) => setSenderName(e.target.value)} className={input} />
              </div>
              <button type="button" disabled={isDefault(locale)} onClick={() => confirm(t("composer.resetConfirm")) && loadTemplate(locale)} className={smallBtn}>
                {t("composer.reset")}
              </button>
            </div>

            <div>
              <label htmlFor="oc-subject" className={label}>
                {t("composer.subject")}
              </label>
              <input id="oc-subject" value={subject} maxLength={OUTREACH_LIMITS.subject} onChange={(e) => setSubject(e.target.value)} className={input} />
            </div>

            <div>
              <label htmlFor="oc-body" className={label}>
                {t("composer.body")}
              </label>
              <textarea id="oc-body" value={body} rows={18} maxLength={OUTREACH_LIMITS.body} onChange={(e) => setBody(e.target.value)} className={`${input} font-mono text-[13px] leading-relaxed`} />
              <p className="mt-1 text-xs text-muted">{t("composer.bodyHint")}</p>
            </div>

            <p className="text-xs text-muted">
              {t("composer.variables")}{" "}
              {OUTREACH_VARIABLES[type].map((v) => (
                <code key={v} className="mr-1.5 inline-block bg-surface-alt px-1 text-foreground">{`{{${v}}}`}</code>
              ))}
            </p>
            {unknown.length > 0 && <p className="text-xs text-amber-300">{t("composer.unknown", { vars: unknown.map((v) => `{{${v}}}`).join(", ") })}</p>}

            <div>
              <span className={label}>{t("composer.recipients", { count: recipients.length })}</span>
              {recent.length > 0 && <p className="mt-1 text-xs text-amber-300">{t("composer.cooldown", { count: recent.length })}</p>}
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs">
                {recipients.map((r, i) => {
                  const days = r.outreach.last ? daysAgo(r.outreach.last.sentAt) : null
                  return (
                    <li key={r.id}>
                      <button type="button" onClick={() => setIndex(i)} className={`text-left hover:text-brand-green ${i === index ? "text-foreground" : "text-muted"}`}>
                        {r.email}
                        {days !== null && days < OUTREACH_COOLDOWN_DAYS && <span className="ml-2 text-amber-300">· {t("composer.recentlySent", { days })}</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>

          {/* Preview */}
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className={label}>{t("composer.preview")}</span>
              <div className="ml-auto flex items-center gap-2">
                <button type="button" aria-label={t("composer.prev")} disabled={index === 0} onClick={() => setIndex((i) => i - 1)} className={smallBtn}>
                  ←
                </button>
                <span className="text-xs text-muted">{t("composer.previewOf", { n: index + 1, total: recipients.length })}</span>
                <button
                  type="button"
                  aria-label={t("composer.next")}
                  disabled={index >= recipients.length - 1}
                  onClick={() => setIndex((i) => i + 1)}
                  className={smallBtn}
                >
                  →
                </button>
              </div>
            </div>
            <div className="mt-2 border border-line bg-surface-alt/40 px-3 py-2 text-sm">
              <p className="truncate text-muted">
                {t("composer.to")}: <span className="text-foreground">{current.email}</span>
              </p>
              <p className="truncate font-semibold text-foreground">{preview.subject}</p>
            </div>
            <iframe title={t("composer.preview")} srcDoc={preview.html} sandbox="" className="mt-2 h-[560px] w-full flex-1 border border-line bg-[#0a0a0a]" />
          </div>
        </div>

        <footer className="flex flex-wrap items-center gap-4 border-t border-line px-5 py-4">
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button type="button" onClick={() => onClose()} disabled={sending} className="ml-auto text-sm font-semibold text-muted hover:text-foreground disabled:opacity-50">
            {t("composer.cancel")}
          </button>
          <button
            type="button"
            onClick={send}
            disabled={sending || !subject.trim() || !body.trim()}
            className="bg-brand-green px-5 py-2.5 text-sm font-bold text-brand-navy transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {sending ? t("composer.sending") : t("composer.confirm", { count: recipients.length })}
          </button>
        </footer>
      </div>
    </div>
  )
}
