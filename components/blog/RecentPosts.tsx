import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getAllPosts } from "@/lib/blog";

/** Home section: the 3 newest posts in the page's language. */
export async function RecentPosts({ locale }: { locale: string }) {
  const posts = getAllPosts(locale).slice(0, 3);
  if (posts.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "recentPosts" });

  return (
    <section id="blog" className="py-24 bg-surface-alt">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <h2 className="text-3xl md:text-5xl font-extrabold text-foreground">{t("title")}</h2>
          <Link href={`/${locale}/blog`} className="text-brand-lime font-semibold hover:underline">
            {t("all")} →
          </Link>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {posts.map((post) => (
            <Link
              key={post.slug}
              href={`/${locale}/blog/${post.slug}`}
              className="group block rounded-2xl border border-line hover:border-brand-lime bg-background transition-colors overflow-hidden"
            >
              {post.coverImage && (
                <div className="relative w-full h-48">
                  <Image
                    src={post.coverImage}
                    alt={post.coverAlt ?? post.title}
                    fill
                    sizes="(min-width: 768px) 33vw, 100vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
              )}
              <div className="p-6">
                <time dateTime={post.date} className="text-xs text-muted">
                  {new Date(post.date).toLocaleDateString(locale === "es" ? "es-MX" : "en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                    timeZone: "UTC",
                  })}
                </time>
                <h3 className="mt-2 text-xl font-extrabold text-foreground group-hover:text-brand-lime transition-colors leading-tight">
                  {post.title}
                </h3>
                <p className="mt-3 text-muted text-sm leading-relaxed line-clamp-3">{post.excerpt}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
