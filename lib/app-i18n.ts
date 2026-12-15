import { cookies } from "next/headers"
import { APP_DEFAULT_LOCALE, APP_LOCALE_COOKIE, isAppLocale, type AppLocale } from "./app-locale"

// El área (app) vive fuera del routing [locale] de next-intl, así que el idioma
// se resuelve por cookie (también ?lang= vía middleware). Inglés es el default.

export { APP_LOCALES, APP_DEFAULT_LOCALE, APP_LOCALE_COOKIE, type AppLocale } from "./app-locale"

/** Resuelve el idioma del app: preferencia del usuario → cookie → default (en). */
export async function getAppLocale(userLocale?: string | null): Promise<AppLocale> {
  if (isAppLocale(userLocale)) return userLocale
  const cookieLocale = (await cookies()).get(APP_LOCALE_COOKIE)?.value
  if (isAppLocale(cookieLocale)) return cookieLocale
  return APP_DEFAULT_LOCALE
}

export async function getAppMessages(locale: AppLocale) {
  return (await import(`../messages/${locale}.json`)).default
}

/** Server-side translator for app pages (same locale resolution as the app layout). */
export async function getAppTranslator(namespace: string) {
  const { createTranslator } = await import("next-intl")
  const locale = await getAppLocale()
  const messages = await getAppMessages(locale)
  return { t: createTranslator({ locale, messages, namespace }), locale }
}
