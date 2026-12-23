import fs from "fs";
import path from "path";
import matter from "gray-matter";

export type PostFrontmatter = {
  title: string;
  /** Optional <title> for search results (used as-is); falls back to the title. */
  seoTitle?: string;
  date: string;
  /** Last real content edit (YYYY-MM-DD). Set it when a published post changes. */
  updated?: string;
  excerpt: string;
  author?: string;
  tags?: string[];
  coverImage?: string;
  /** Optional alt text for the cover image; falls back to the title. */
  coverAlt?: string;
  alternates?: Record<string, string>;
  draft?: boolean;
};

export type PostMeta = PostFrontmatter & {
  slug: string;
};

export type Post = PostMeta & {
  content: string;
};

const contentDir = path.join(process.cwd(), "content/blog");

function getLocaleDir(locale: string) {
  return path.join(contentDir, locale);
}

export function getPostSlugs(locale: string): string[] {
  const dir = getLocaleDir(locale);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".mdx") || f.endsWith(".md"))
    .map((f) => f.replace(/\.(mdx|md)$/, ""));
}

export function getPostBySlug(slug: string, locale: string): Post | null {
  const dir = getLocaleDir(locale);
  const mdxPath = path.join(dir, `${slug}.mdx`);
  const mdPath = path.join(dir, `${slug}.md`);
  const filePath = fs.existsSync(mdxPath) ? mdxPath : fs.existsSync(mdPath) ? mdPath : null;

  if (!filePath) return null;

  const raw = fs.readFileSync(filePath, "utf8");
  const { data, content } = matter(raw);

  return {
    slug,
    content,
    title: data.title ?? "Untitled",
    seoTitle: data.seoTitle,
    date: data.date ?? "",
    updated: data.updated,
    excerpt: data.excerpt ?? "",
    author: data.author,
    tags: data.tags,
    coverImage: data.coverImage,
    coverAlt: data.coverAlt,
    alternates: data.alternates,
    draft: data.draft ?? false,
  };
}

export function getAlternateSlug(slug: string, fromLocale: string, toLocale: string): string | null {
  const post = getPostBySlug(slug, fromLocale);
  return post?.alternates?.[toLocale] ?? null;
}

export function getAllPosts(locale: string): PostMeta[] {
  const slugs = getPostSlugs(locale);
  return slugs
    .map((slug) => {
      const post = getPostBySlug(slug, locale);
      if (!post) return null;
      const { content: _content, ...meta } = post;
      return meta;
    })
    .filter((p): p is PostMeta => p !== null && !p.draft)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** When a post last changed: its edit date, or the publication date. */
export function postLastModified(post: Pick<PostMeta, "date" | "updated">): Date {
  return new Date(post.updated ?? post.date);
}

/**
 * Posts to read next, in the same language: most tags in common first (newest
 * wins ties), then the newest ones, so every post links to `limit` others.
 */
export function getRelatedPosts(slug: string, locale: string, limit = 3): PostMeta[] {
  const all = getAllPosts(locale);
  const tags = getPostBySlug(slug, locale)?.tags ?? [];
  const shared = (p: PostMeta) => p.tags?.filter((t) => tags.includes(t)).length ?? 0;
  return all
    .filter((p) => p.slug !== slug)
    .sort((a, b) => shared(b) - shared(a)) // stable: keeps newest first
    .slice(0, limit);
}

// ─── SEO: canonical + hreflang for a post ────────────────────────────────────
// Slugs differ per locale (linked through the `alternates` frontmatter), so the
// generic same-path buildAlternates() helpers don't apply to posts.

export const BLOG_SITE_URL = "https://www.w3runn3rs.com";
const BLOG_LOCALES = ["en", "es"] as const;

export function postUrl(locale: string, slug: string): string {
  return `${BLOG_SITE_URL}/${locale}/blog/${slug}`;
}

/**
 * canonical: always the post itself.
 * languages: itself + each translation that exists and isn't a draft;
 * x-default → the English version when there is one.
 */
export function getPostAlternates(
  slug: string,
  locale: string
): { canonical: string; languages: Record<string, string> } | null {
  const post = getPostBySlug(slug, locale);
  if (!post) return null;

  const canonical = postUrl(locale, slug);
  const languages: Record<string, string> = { [locale]: canonical };

  for (const other of BLOG_LOCALES) {
    if (other === locale) continue;
    const altSlug = post.alternates?.[other];
    const altPost = altSlug ? getPostBySlug(altSlug, other) : null;
    if (altSlug && altPost && !altPost.draft) {
      languages[other] = postUrl(other, altSlug);
    }
  }
  if (languages.en) languages["x-default"] = languages.en;

  return { canonical, languages };
}
