import createNextIntlPlugin from "next-intl/plugin";
import { blogRedirects } from "./lib/blog-redirects.mjs";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Disable streaming metadata: title/canonical/hreflang must be in <head> for
  // every user agent. Since Next 15.2, dynamic pages stream metadata into
  // <body> for non-"limited" bots (Googlebot included), and Google ignores
  // rel=canonical inside <body>.
  htmlLimitedBots: /.*/,
  // The sitemap is dynamic (it reads the host: www vs app), so it runs as a
  // function and only sees files that are traced into it. lib/blog reads the
  // MDX files with fs at runtime; without this the blog posts silently vanish.
  // The home lists the newest posts, so it needs them too.
  outputFileTracingIncludes: {
    "/sitemap.xml": ["./content/blog/**/*"],
    "/\\[locale\\]": ["./content/blog/**/*"],
  },
  // The waitlist is gone: its old URLs go to the app's sign-up, in their language.
  async redirects() {
    const signUp = (lang) => `https://app.w3runn3rs.com/auth/sign-in?mode=signup&lang=${lang}`;
    return [
      { source: "/waitlist", destination: signUp("en"), permanent: true },
      { source: "/en/waitlist", destination: signUp("en"), permanent: true },
      { source: "/es/waitlist", destination: signUp("es"), permanent: true },
      // Admin › Waitlist is now Admin › Users (?tab= is carried over).
      { source: "/admin/waitlist", destination: "/admin/users", permanent: true },
      ...blogRedirects(),
    ];
  },
  images: {
    remotePatterns: [
      // Fotos de perfil de Google OAuth
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      // Avatares subidos a Vercel Blob
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
    ],
  },
};

export default withNextIntl(nextConfig);
