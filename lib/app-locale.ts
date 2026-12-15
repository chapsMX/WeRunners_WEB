// App locale basics with no server-only imports, so middleware can use them.
// The app (outside next-intl's [locale] routing) keeps its language in a cookie.

export type AppLocale = "en" | "es"

export const APP_LOCALES: AppLocale[] = ["en", "es"]
export const APP_DEFAULT_LOCALE: AppLocale = "en"
export const APP_LOCALE_COOKIE = "app-locale"
export const APP_LOCALE_MAX_AGE = 60 * 60 * 24 * 365 // 1 year

export function isAppLocale(value: string | undefined | null): value is AppLocale {
  return value === "en" || value === "es"
}
