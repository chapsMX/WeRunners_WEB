// Outcome of the Suunto OAuth callback, passed to /dashboard as ?suunto=<result>.
export const SUUNTO_RESULTS = [
  "connected",
  "denied",
  "invalid_state",
  "in_use", // that Suunto account is linked to another We Runners user
  "other_provider",
  "failed",
] as const

export type SuuntoResult = (typeof SUUNTO_RESULTS)[number]

export function parseSuuntoResult(value: unknown): SuuntoResult | null {
  return typeof value === "string" && (SUUNTO_RESULTS as readonly string[]).includes(value) ? (value as SuuntoResult) : null
}
