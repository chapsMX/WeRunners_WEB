"use client"

import { useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import type { AccessRow } from "@/lib/admin-data"
import { outreachHistoryAction } from "@/app/(app)/(protected)/(onboarded)/admin/waitlist/actions"

type Entry = Awaited<ReturnType<typeof outreachHistoryAction>>[number]

/** Side drawer: every email sent to one runner, newest first. */
export function OutreachHistory({ row, locale, onClose }: { row: AccessRow; locale: string; onClose: () => void }) {
  const t = useTranslations("clubAdmin.waitlist")
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    outreachHistoryAction(row.id)
      .then((e) => alive && setEntries(e))
      .catch(() => alive && setEntries([]))
    return () => {
      alive = false
    }
  }, [row.id])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const when = (d: Date) => new Date(d).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" role="dialog" aria-modal="true" onClick={onClose}>
      <aside className="h-full w-full max-w-lg overflow-y-auto border-l border-line bg-background p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <h2 className="min-w-0 flex-1 break-words text-lg font-bold text-foreground">{t("history.title", { email: row.email })}</h2>
          <button type="button" onClick={onClose} className="text-sm font-semibold text-muted hover:text-foreground">
            {t("history.close")}
          </button>
        </div>

        {entries === null ? (
          <p className="mt-6 text-sm text-muted">{t("history.loading")}</p>
        ) : entries.length === 0 ? (
          <p className="mt-6 text-sm text-muted">{t("history.empty")}</p>
        ) : (
          <ul className="mt-5 space-y-3">
            {entries.map((e) => (
              <li key={e.id} className="border border-line bg-surface-alt/40 p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={e.status === "SENT" ? "font-semibold text-brand-green" : "font-semibold text-red-400"}>{t(`history.${e.status}`)}</span>
                  <span className="text-muted">· {t(`outreachType.${e.type}`)} · {e.locale.toUpperCase()}</span>
                  <span className="ml-auto text-muted">{when(e.sentAt)}</span>
                </div>
                <p className="mt-2 font-semibold text-foreground">{e.subject}</p>
                <p className="text-xs text-muted">{t("history.by", { name: e.sentBy.name })}</p>
                {e.error && <p className="mt-2 break-words text-xs text-red-400">{e.error}</p>}
                <button type="button" onClick={() => setOpen(open === e.id ? null : e.id)} className="mt-2 text-xs font-semibold text-foreground hover:text-brand-green">
                  {open === e.id ? t("history.hideBody") : t("history.viewBody")}
                </button>
                {open === e.id && <pre className="mt-2 whitespace-pre-wrap break-words border-t border-line pt-2 font-sans text-sm text-muted">{e.body}</pre>}
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  )
}
