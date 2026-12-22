// Where each runner with beta access stands (superadmin › Waitlist). Pure: the
// caller loads the data, this decides. The state comes from real data (active
// membership + a connected watch), not from User.onboardingCompletedAt: those
// two are what make their kilometers count.

export type AccessStatus = "ACTIVE" | "NEEDS_ONBOARDING" | "NO_ACCOUNT"

export type AccessState =
  | { status: "ACTIVE"; missingClub: false; missingDevice: false }
  | { status: "NEEDS_ONBOARDING"; missingClub: boolean; missingDevice: boolean }
  | { status: "NO_ACCOUNT"; missingClub: true; missingDevice: true }

type Connection = { isActive: boolean } | null | undefined

/** What we need to know about the matching account. */
export type AccessUser = {
  /** Active club membership (ClubMembership.activeUserId = user), if any. */
  activeMembership: unknown | null
  garminConnection?: Connection
  polarConnection?: Connection
  suuntoConnection?: Connection
  /** Strava is never a watch (no activity ingestion): ignored on purpose. */
  stravaConnection?: Connection
}

/** Waitlist and accounts are matched by email, normalized on both sides. */
export const normalizeEmail = (email: string) => email.trim().toLowerCase()

export type WatchProvider = "GARMIN" | "POLAR" | "SUUNTO"

export const WATCH_LABEL: Record<WatchProvider, string> = { GARMIN: "Garmin", POLAR: "Polar", SUUNTO: "Suunto" }

/** Watch providers the runner has connected right now (Garmin, Polar, Suunto). */
export function connectedWatches(user: AccessUser): WatchProvider[] {
  const out: WatchProvider[] = []
  if (user.garminConnection?.isActive) out.push("GARMIN")
  if (user.polarConnection?.isActive) out.push("POLAR")
  if (user.suuntoConnection?.isActive) out.push("SUUNTO")
  return out
}

export function getAccessStatus(user: AccessUser | null | undefined): AccessState {
  if (!user) return { status: "NO_ACCOUNT", missingClub: true, missingDevice: true }
  const missingClub = !user.activeMembership
  const missingDevice = connectedWatches(user).length === 0
  if (!missingClub && !missingDevice) return { status: "ACTIVE", missingClub: false, missingDevice: false }
  return { status: "NEEDS_ONBOARDING", missingClub, missingDevice }
}
