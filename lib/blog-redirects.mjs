import fs from "fs";
import path from "path";
import matter from "gray-matter";

// Permanent redirects for blog URLs with the wrong or no language, built from
// the posts' frontmatter (used by next.config.mjs, so plain JS). Slugs differ
// per language, and Google already found URLs that mix them (404s).

const LOCALES = ["en", "es"];

function readPosts(locale) {
  const dir = path.join(process.cwd(), "content/blog", locale);
  const posts = new Map();
  for (const file of fs.readdirSync(dir)) {
    if (!/\.mdx?$/.test(file)) continue;
    const { data } = matter(fs.readFileSync(path.join(dir, file), "utf8"));
    posts.set(file.replace(/\.mdx?$/, ""), data);
  }
  return posts;
}

export function blogRedirects() {
  const posts = Object.fromEntries(LOCALES.map((l) => [l, readPosts(l)]));
  const redirects = [];

  for (const locale of LOCALES) {
    const other = locale === "en" ? "es" : "en";
    for (const [slug, data] of posts[locale]) {
      // Same slug in both languages: every URL already works, and /blog/<slug>
      // depends on the visitor's language (next-intl).
      if (data.draft || posts[other].has(slug)) continue;

      const own = `/${locale}/blog/${slug}`;
      const translation = posts[other].get(data.alternates?.[other]);
      redirects.push(
        {
          source: `/${other}/blog/${slug}`,
          destination: translation && !translation.draft ? `/${other}/blog/${data.alternates[other]}` : own,
          permanent: true,
        },
        { source: `/blog/${slug}`, destination: own, permanent: true },
      );
    }
  }
  return redirects;
}
