"use client"

import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState } from "react"
import type { Brand } from "@/components/brand-logos"
import { trackEvent } from "@/lib/analytics"

/** Disconnects the watch of someone who only uses Shares, after asking once. */
export function Disconnect({ brand }: { brand: Brand }) {
  const t = useTranslations("shares")
  const router = useRouter()
  const [step, setStep] = useState<"idle" | "asking" | "busy" | "failed">("idle")

  async function disconnect() {
    setStep("busy")
    const res = await fetch(`/api/integrations/${brand}/disconnect`, { method: "POST" }).catch(() => null)
    // 404: it was already disconnected.
    if (!res || (!res.ok && res.status !== 404)) return setStep("failed")
    if (res.ok) trackEvent.disconnectDevice(brand)
    // Also drops ?garmin=connected, or the refresh would show that notice again.
    router.replace(window.location.pathname)
    router.refresh()
  }

  if (step === "idle") {
    return (
      <button type="button" className="quiet underline" onClick={() => setStep("asking")}>
        {t("disconnect")}
      </button>
    )
  }
  return (
    <div className="confirm" role="group" aria-label={t("disconnect")}>
      <p>{t(step === "failed" ? "disconnectFailed" : "disconnectConfirm")}</p>
      <button type="button" className="danger" disabled={step === "busy"} onClick={disconnect}>
        {t("disconnectYes")}
      </button>
      <button type="button" disabled={step === "busy"} onClick={() => setStep("idle")}>
        {t("disconnectNo")}
      </button>
    </div>
  )
}
