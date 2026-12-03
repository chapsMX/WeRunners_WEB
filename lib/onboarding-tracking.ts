// One-shot GA4 signals passed from server actions that end in redirect()
// (onboarding, app club request) to the landing page as query params. The page
// parses them here (whitelist) and renders <OnboardingTracker>, which fires the
// events once and strips every param below so a refresh doesn't count twice.

import type { JoinMethod, JoinStatus, SignUpMethod } from "@/lib/analytics"

export const TRACKING_PARAMS = ["signup", "club", "club_id", "club_method", "club_request"] as const

type Raw = string | string[] | undefined
export type TrackingSearchParams = Partial<Record<(typeof TRACKING_PARAMS)[number], Raw>>

export type OnboardingSignals = {
  signUp: SignUpMethod | null
  join: { clubId: string; status: JoinStatus; method: JoinMethod } | null
  clubRequest: boolean
}

export type OnboardingClubOutcome =
  | { club: "none" }
  | { club: JoinStatus; clubId: string; method: Extract<JoinMethod, "onboarding" | "assigned"> }

/** Query string (without "?") for the onboarding redirect. */
export function onboardingQuery(signup: SignUpMethod, outcome: OnboardingClubOutcome): string {
  const q = new URLSearchParams({ signup, club: outcome.club })
  if (outcome.club !== "none") {
    q.set("club_id", outcome.clubId)
    q.set("club_method", outcome.method)
  }
  return q.toString()
}

const one = (v: Raw) => (Array.isArray(v) ? v[0] : v)
const ID = /^[a-z0-9]{1,40}$/i

/** Whitelisted signals, or null when there is nothing to fire. */
export function parseOnboardingSignals(params: TrackingSearchParams): OnboardingSignals | null {
  const signup = one(params.signup)
  const club = one(params.club)
  const clubId = one(params.club_id)
  const method = one(params.club_method)

  const signUp = signup === "google" || signup === "email" ? signup : null
  let join: OnboardingSignals["join"] = null
  if (
    (club === "joined" || club === "requested") &&
    clubId && ID.test(clubId) &&
    (method === "onboarding" || method === "assigned")
  ) {
    join = { clubId, status: club, method }
  }
  const clubRequest = one(params.club_request) === "submitted"

  return signUp || join || clubRequest ? { signUp, join, clubRequest } : null
}
