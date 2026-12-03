"use client"

import { useEffect, useRef } from "react"
import { trackEvent, type DeviceProvider } from "@/lib/analytics"
import { claimFirstActivityTracking } from "@/app/(app)/(protected)/(onboarded)/dashboard/actions"

/**
 * Rendered by the dashboard while User.firstActivityTrackedAt is null and the
 * runner has a run that counts. Claims the mark on the server first and fires
 * GA4 `first_activity_synced` only if this call set it.
 */
export function FirstActivityTracker({ provider }: { provider: DeviceProvider }) {
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return // StrictMode double mount
    started.current = true
    claimFirstActivityTracking()
      .then((claimed) => {
        if (claimed) trackEvent.firstActivitySynced(provider)
      })
      .catch(() => {})
  }, [provider])

  return null
}
