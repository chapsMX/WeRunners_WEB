import type { Metadata } from "next";
import { routing } from "@/i18n/routing";
import { appOpenGraph, appTwitter } from "@/lib/app-share-metadata";

const BASE_URL = "https://www.w3runn3rs.com";
const locales  = routing.locales;

/**
 * Genera el bloque `alternates` (canonical + hreflang) para una ruta.
 *
 * @param locale  - El locale activo, ej. "en" o "es"
 * @param path    - La ruta SIN locale, ej. "" | "/events" | "/blog/mi-post"
 */
export function buildAlternates(locale: string, path: string): Metadata["alternates"] {
  const languages: Record<string, string> = {};

  for (const l of locales) {
    languages[l] = `${BASE_URL}/${l}${path}`;
  }
  languages["x-default"] = `${BASE_URL}/en${path}`;

  return {
    canonical: `${BASE_URL}/${locale}${path}`,
    languages,
  };
}

/**
 * Construye un objeto Metadata con canonical + hreflang listos para Search Console.
 * Mezcla los overrides opcionales sobre la base.
 *
 * With a title and description, the link preview (Open Graph + Twitter) uses
 * them too; without this it would inherit the home's from the layout. Pages
 * with their own share card pass openGraph/twitter and those win.
 */
export function buildPageMetadata(
  locale: string,
  path: string,
  overrides: Partial<Metadata> = {}
): Metadata {
  const { title, description } = overrides;
  const share: Partial<Metadata> =
    typeof title === "string" && typeof description === "string"
      ? {
          openGraph: {
            ...appOpenGraph,
            title,
            description,
            url: `${BASE_URL}/${locale}${path}`,
            locale: locale === "es" ? "es_MX" : "en_US",
            alternateLocale: locale === "es" ? ["en_US"] : ["es_MX", "es_ES"],
          },
          twitter: { ...appTwitter, title, description },
        }
      : {};

  return {
    ...share,
    ...overrides,
    alternates: buildAlternates(locale, path),
  };
}
