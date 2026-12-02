"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"

/** Approve / reject (with an optional reason) a pending event. */
export function EventModeration({
  onDecide,
}: {
  onDecide: (decision: "APPROVED" | "REJECTED", reason: string | null) => Promise<{ ok: boolean; emailed?: boolean }>
}) {
  const t = useTranslations("eventAdmin.moderation")
  const router = useRouter()
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState("")
  const [message, setMessage] = useState<string | null>(null)
  const [pending, start] = useTransition()

  const decide = (decision: "APPROVED" | "REJECTED") =>
    start(async () => {
      const result = await onDecide(decision, decision === "REJECTED" ? reason : null)
      if (!result.ok) return setMessage(t("failed"))
      // The row stops being "pending" and re-renders without this component, so a
      // failed runner email has to be said now, not in the inline message.
      if (result.emailed === false) window.alert(t("emailFailed"))
      router.refresh()
    })

  const btn = "px-3 py-1.5 text-sm font-semibold transition-opacity disabled:opacity-50"
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => decide("APPROVED")} className={`${btn} bg-brand-green text-brand-navy hover:opacity-90`}>
          {t("approve")}
        </button>
        {!rejecting ? (
          <button type="button" disabled={pending} onClick={() => setRejecting(true)} className={`${btn} border border-line text-foreground hover:border-red-400 hover:text-red-400`}>
            {t("reject")}
          </button>
        ) : (
          <button type="button" disabled={pending} onClick={() => decide("REJECTED")} className={`${btn} border border-red-400 text-red-400`}>
            {t("confirmReject")}
          </button>
        )}
      </div>
      {rejecting && (
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          rows={2}
          placeholder={t("reasonPlaceholder")}
          className="w-full border border-line bg-surface-alt/40 px-3 py-2 text-sm text-foreground placeholder:text-muted/50 focus:border-brand-green focus:outline-none"
        />
      )}
      {message && <p className="text-xs text-amber-400">{message}</p>}
    </div>
  )
}
