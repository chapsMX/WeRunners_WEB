import { MetadataRoute } from "next";
import { headers } from "next/headers";
import { getAllPosts, getPostAlternates } from "@/lib/blog";
import { appSitemap, isAppHost } from "@/lib/app-seo";
import { getEventSitemapEntries } from "@/lib/events";

const BASE_URL = "https://www.w3runn3rs.com";
const locales = ["en", "es"] as const;

// ─── Rutas estáticas ──────────────────────────────────────────────────────────
// Agrega aquí cualquier nueva ruta que agregues al sitio.
const staticRoutes: {
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}[] = [
  { path: "",               changeFrequency: "weekly",  priority: 1.0 },
  { path: "/events",        changeFrequency: "weekly",  priority: 0.9 },
  { path: "/for-clubs",     changeFrequency: "monthly", priority: 0.8 },
  { path: "/ambassadors",   changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog",          changeFrequency: "weekly",  priority: 0.8 },
  { path: "/waitlist",      changeFrequency: "monthly", priority: 0.6 },
  { path: "/privacy-policy",    changeFrequency: "yearly", priority: 0.3 },
  { path: "/terms-of-service",  changeFrequency: "yearly", priority: 0.3 },
];

// ─── Builder de alternates ────────────────────────────────────────────────────
function buildAlternates(path: string) {
  const languages: Record<string, string> = {};
  for (const locale of locales) {
    languages[locale] = `${BASE_URL}/${locale}${path}`;
  }
  languages["x-default"] = `${BASE_URL}/en${path}`;
  return { languages };
}

// ─── Sitemap principal ────────────────────────────────────────────────────────
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // app.w3runn3rs.com: clubs, profiles, leaderboard (lib/app-seo).
  if (isAppHost((await headers()).get("host"))) return appSitemap();

  const entries: MetadataRoute.Sitemap = [];
  const now = new Date();

  // Rutas estáticas — una entrada por locale
  for (const route of staticRoutes) {
    const alternates = buildAlternates(route.path);

    for (const locale of locales) {
      entries.push({
        url: `${BASE_URL}/${locale}${route.path}`,
        lastModified: now,
        changeFrequency: route.changeFrequency,
        priority: route.priority,
        alternates,
      });
    }
  }

  // Blog posts publicados (getAllPosts excluye drafts). Los slugs cambian por
  // idioma, así que los alternates salen del frontmatter (getPostAlternates).
  for (const locale of locales) {
    for (const post of getAllPosts(locale)) {
      const alt = getPostAlternates(post.slug, locale);
      if (!alt) continue;
      entries.push({
        url: alt.canonical,
        lastModified: new Date(post.date),
        changeFrequency: "monthly",
        priority: 0.7,
        alternates: { languages: alt.languages },
      });
    }
  }

  // Events: one URL each, in the language the event is written in (its canonical).
  for (const event of await getEventSitemapEntries()) {
    entries.push({
      url: `${BASE_URL}/${event.language}/events/${event.slug}`,
      lastModified: event.updatedAt,
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }

  return entries;
}
