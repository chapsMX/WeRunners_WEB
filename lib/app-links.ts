// Landing → app links. Relative in dev (localhost serves both, like the header's
// leaderboard link). ?lang= opens the app in the landing's language (middleware
// stores it in the app-locale cookie).

type Locale = "en" | "es"

const APP_BASE = process.env.NODE_ENV === "production" ? "https://app.w3runn3rs.com" : ""

/** Create-account screen. */
export const signUpUrl = (locale: Locale) => `${APP_BASE}/auth/sign-in?mode=signup&lang=${locale}`

/** Signed in → dashboard; otherwise middleware sends them to sign-in. */
export const signInUrl = (locale: Locale) => `${APP_BASE}/dashboard?lang=${locale}`

/** The runner's dashboard, where the watch is connected. */
export const dashboardUrl = `${APP_BASE}/dashboard`

/** Profile and watch settings. */
export const settingsUrl = `${APP_BASE}/settings`
