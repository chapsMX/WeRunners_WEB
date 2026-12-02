"use client"

import Link from "next/link"
import { useState } from "react"
import { useTranslations } from "next-intl"
import type { AccessRow } from "@/lib/admin-data"
import { OUTREACH_COOLDOWN_DAYS, daysAgo, type OutreachType } from "@/lib/admin/outreach"
import { OutreachComposer } from "./OutreachComposer"
import { OutreachHistory } from "./OutreachHistory"

const smallBtn =
  "border border-line px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:border-brand-green hover:text-brand-green disabled:opacity-50"

/**
 * "Needs onboarding" / "No account" tabs: pick runners (one or many), write the
 * email in the composer, and open anyone's history from the "Sent" count.
 */
export function OutreachTable({
  rows,
  type,
  locale,
  soloClub,
}: {
  rows: AccessRow[]
  type: OutreachType
  locale: string
  soloClub: boolean
}) {
  const t = useTranslations("clubAdmin.waitlist")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [composing, setComposing] = useState<AccessRow[] | null>(null)
  const [history, setHistory] = useState<AccessRow | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const date = (d: Date) => new Date(d).toLocaleDateString(locale, { dateStyle: "medium" })
  const onboarding = type === "ONBOARDING_REMINDER"

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id))

  const missing = (r: AccessRow) => (r.missingClub && r.missingDevice ? t("missing.both") : r.missingClub ? t("missing.club") : t("missing.device"))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            className="accent-brand-green"
            checked={allSelected}
            onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))}
          />
          {t("selectAll")}
        </label>
        <button
          type="button"
          disabled={selected.size === 0}
          onClick={() => setComposing(rows.filter((r) => selected.has(r.id)))}
          className="ml-auto bg-brand-green px-4 py-2 text-sm font-bold text-brand-navy transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          {t("sendSelected", { count: selected.size })}
        </button>
      </div>

      {result && (
        <p role="status" className="border border-brand-green/40 bg-brand-green/10 px-4 py-3 text-sm text-foreground">
          {result}
        </p>
      )}

      <div className="overflow-x-auto border border-line bg-surface-alt/40">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="w-10 px-4 py-3" />
              <th className="px-2 py-3 font-semibold">{t("cols.runner")}</th>
              {onboarding && <th className="px-2 py-3 font-semibold">{t("cols.missing")}</th>}
              <th className="px-2 py-3 font-semibold">{onboarding ? t("cols.account") : t("cols.joinedList")}</th>
              <th className="px-2 py-3 font-semibold">{t("cols.lastSent")}</th>
              <th className="px-2 py-3 font-semibold">{t("cols.sent")}</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const recent = r.outreach.last && daysAgo(r.outreach.last.sentAt) < OUTREACH_COOLDOWN_DAYS
              return (
                <tr key={r.id} className={selected.has(r.id) ? "bg-brand-green/5" : undefined}>
                  <td className="px-4 py-3">
                    <input type="checkbox" className="accent-brand-green" checked={selected.has(r.id)} onChange={() => toggle(r.id)} aria-label={r.email} />
                  </td>
                  <td className="max-w-[260px] px-2 py-3">
                    <p className="truncate font-semibold text-foreground">
                      {r.account?.name || r.name || r.email}
                      {r.account?.username && (
                        <Link href={`/u/${r.account.username}`} className="ml-2 text-xs font-normal text-muted hover:text-brand-green">
                          @{r.account.username}
                        </Link>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted">{r.email}</p>
                  </td>
                  {onboarding && <td className="px-2 py-3 text-foreground">{missing(r)}</td>}
                  <td className="whitespace-nowrap px-2 py-3 text-muted">{date(r.account?.createdAt ?? r.createdAt)}</td>
                  <td className="whitespace-nowrap px-2 py-3">
                    {r.outreach.last ? (
                      <>
                        <p className={recent ? "font-semibold text-amber-300" : "text-muted"}>{date(r.outreach.last.sentAt)}</p>
                        <p className="text-xs text-muted">{t(`outreachType.${r.outreach.last.type}`)}</p>
                      </>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td className="px-2 py-3">
                    <button type="button" onClick={() => setHistory(r)} className="font-semibold text-foreground underline-offset-2 hover:text-brand-green hover:underline">
                      {r.outreach.sent}
                      {r.outreach.attempts > r.outreach.sent && <span className="ml-1 text-xs text-red-400">(+{r.outreach.attempts - r.outreach.sent})</span>}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => setComposing([r])} className={smallBtn}>
                      {t("send")}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {composing && (
        <OutreachComposer
          type={type}
          recipients={composing}
          soloClub={soloClub}
          onClose={(message) => {
            setComposing(null)
            if (message) {
              setResult(message)
              setSelected(new Set())
            }
          }}
        />
      )}
      {history && <OutreachHistory row={history} locale={locale} onClose={() => setHistory(null)} />}
    </div>
  )
}
