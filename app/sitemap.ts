import { MetadataRoute } from "next";
import { headers } from "next/headers";
import { getAllPosts, getPostAlternates, postLastModified } from "@/lib/blog";
import { appSitemap, isAppHost } from "@/lib/app-seo";
import { getEventSitemapEntries } from "@/lib/events";
import { isSharesHost } from "@/lib/hosts";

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

/** Newest of the dates, or undefined (lastmod is then left out). */
function latest(dates: Date[]): Date | undefined {
  return dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : undefined;
}

// ─── Sitemap principal ────────────────────────────────────────────────────────
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // app.w3runn3rs.com: clubs, profiles, leaderboard (lib/app-seo).
  const host = (await headers()).get("host");
  if (isAppHost(host)) return appSitemap();
  if (isSharesHost(host)) return [];

  const entries: MetadataRoute.Sitemap = [];
  const events = await getEventSitemapEntries();

  // lastmod only where there's a real date: Google stops trusting it when every
  // request says "now". Fixed pages go without it.
  const lastModifiedOf = (path: string, locale: string): Date | undefined => {
    if (path === "/blog") return latest(getAllPosts(locale).map(postLastModified));
    if (path === "/events") return latest(events.map((e) => e.updatedAt));
    return undefined;
  };

  // Rutas estáticas — una entrada por locale
  for (const route of staticRoutes) {
    const alternates = buildAlternates(route.path);

    for (const locale of locales) {
      entries.push({
        url: `${BASE_URL}/${locale}${route.path}`,
        lastModified: lastModifiedOf(route.path, locale),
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
        lastModified: postLastModified(post),
        changeFrequency: "monthly",
        priority: 0.7,
        alternates: { languages: alt.languages },
      });
    }
  }

  // Events: one URL each, in the language the event is written in (its canonical).
  for (const event of events) {
    entries.push({
      url: `${BASE_URL}/${event.language}/events/${event.slug}`,
      lastModified: event.updatedAt,
      changeFrequency: "weekly",
      priority: 0.7,
    });
  }

  return entries;
}
