"use client"

import { useEffect } from "react"
import { trackEvent } from "@/lib/analytics"
import { TRACKING_PARAMS, type OnboardingSignals } from "@/lib/onboarding-tracking"

/**
 * Fires the GA4 events a redirecting server action left in the URL (see
 * lib/onboarding-tracking): `sign_up` and `join_group` after onboarding,
 * `register_club` after an app club request. Then drops all those params in
 * one replaceState so a refresh doesn't count them twice.
 */
export function OnboardingTracker({ signals }: { signals: OnboardingSignals }) {
  const { signUp, join, clubRequest } = signals
  const joinClubId = join?.clubId
  const joinStatus = join?.status
  const joinMethod = join?.method

  useEffect(() => {
    if (signUp) trackEvent.signUp(signUp)
    if (joinClubId && joinStatus && joinMethod) {
      trackEvent.joinGroup({ clubId: joinClubId, status: joinStatus, method: joinMethod })
    }
    if (clubRequest) trackEvent.registerClub("app")

    const url = new URL(window.location.href)
    for (const p of TRACKING_PARAMS) url.searchParams.delete(p)
    window.history.replaceState(window.history.state, "", url)
  }, [signUp, joinClubId, joinStatus, joinMethod, clubRequest])

  return null
}
