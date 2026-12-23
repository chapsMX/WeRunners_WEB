import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  // A list of all locales that are supported
  locales: ["en", "es"],

  // Used when no locale matches
  defaultLocale: "en",

  // No hreflang in the HTTP Link header: it assumes the same slug in every
  // language, so blog posts pointed Google to 404s. Each page's <head> has the
  // right ones (lib/metadata, getPostAlternates).
  alternateLinks: false,
});
