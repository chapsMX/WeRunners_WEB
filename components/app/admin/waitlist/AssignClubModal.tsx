"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import type { AssignableClub } from "@/lib/admin-data"
import { assignClubAction } from "@/app/(app)/(protected)/(onboarded)/admin/users/actions"

/**
 * Modal to add a runner without a club to one. Solo Running Club comes
 * preselected (they can leave it on their own); any other club warns that
 * the runner won't be able to switch.
 */
export function AssignClubModal({
  runner,
  clubs,
  soloClubId,
  onClose,
}: {
  runner: { id: string; name: string; email: string }
  clubs: AssignableClub[]
  soloClubId: string | null
  onClose: (resultMessage?: string) => void
}) {
  const t = useTranslations("clubAdmin.waitlist")
  const router = useRouter()
  const [clubId, setClubId] = useState(soloClubId ?? "")
  const [error, setError] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()
  const club = clubs.find((c) => c.id === clubId)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !saving && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose, saving])

  function save() {
    setError(null)
    startSaving(async () => {
      try {
        const res = await assignClubAction(runner.id, clubId)
        if (!res.ok) {
          setError(t(`assign.errors.${res.error}`))
          return
        }
        router.refresh()
        onClose(t(res.emailed ? "assign.done" : "assign.doneNoEmail", { name: runner.name, club: res.clubName }))
      } catch {
        setError(t("assign.errors.network"))
      }
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ac-title"
    >
      <div className="w-full max-w-lg border border-line bg-background">
        <header className="border-b border-line px-5 py-4">
          <h2 id="ac-title" className="break-words text-lg font-bold text-foreground">
            {t("assign.title", { name: runner.name })}
          </h2>
          <p className="break-words text-xs text-muted">{runner.email}</p>
        </header>

        <div className="space-y-4 p-5">
          <div>
            <label htmlFor="ac-club" className="block text-xs font-semibold uppercase tracking-wide text-muted">
              {t("assign.club")}
            </label>
            <select
              id="ac-club"
              autoFocus
              value={clubId}
              disabled={saving}
              onChange={(e) => setClubId(e.target.value)}
              className="mt-1 w-full border border-line bg-surface-alt px-3 py-2 text-sm text-foreground focus:border-brand-green focus:outline-none disabled:opacity-50"
            >
              <option value="" disabled>
                {t("assign.pick")}
              </option>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {[c.name, c.city].filter(Boolean).join(" · ")}
                </option>
              ))}
            </select>
          </div>

          {club && (
            <div className="space-y-2 text-sm text-muted">
              <p>{t("assign.fromNow")}</p>
              {club.freeSwitch ? <p>{t("assign.freeSwitch")}</p> : <p className="text-amber-300">{t("assign.locked")}</p>}
              {club.joinPolicy === "APPROVAL" && <p>{t("assign.approval")}</p>}
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center gap-4 border-t border-line px-5 py-4">
          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={() => onClose()}
            disabled={saving}
            className="ml-auto text-sm font-semibold text-muted hover:text-foreground disabled:opacity-50"
          >
            {t("assign.cancel")}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving || !club}
            className="bg-brand-green px-5 py-2.5 text-sm font-bold text-brand-navy transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving ? t("assign.saving") : t("assign.button")}
          </button>
        </footer>
      </div>
    </div>
  )
}
