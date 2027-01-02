"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { WWW_ORIGIN } from "@/lib/hosts";
import { cn } from "@/lib/utils";
import { XIcon, InstagramIcon, FarcasterIcon, StravaIcon } from "@/components/ui/SocialIcons";

const SOCIAL_LINKS = [
  { name: "Twitter/X",  href: "https://x.com/w3runn3rs",                    icon: <XIcon size={18} /> },
  { name: "Instagram",  href: "https://www.instagram.com/w3runn3rs",         icon: <InstagramIcon size={18} /> },
  { name: "Farcaster",  href: "https://farcaster.xyz/w3runn3rs",             icon: <FarcasterIcon size={18} /> },
  { name: "Strava",     href: "https://www.strava.com/clubs/runn3rs",        icon: <StravaIcon size={18} /> },
];

/** `shares`: on shares., where the links go to the website and the language is a cookie. */
export default function Footer({ shares = false }: { shares?: boolean }) {
  const t = useTranslations("footer");
  const pathname = usePathname();
  const appLocale = useLocale();
  const locale = (shares ? appLocale : pathname.slice(1, 3)) === "es" ? "es" : "en";
  const site = `${shares ? WWW_ORIGIN : ""}/${locale}`;
  return (
    <footer className="bg-surface-alt border-t border-line">
      <div className={cn("mx-auto px-4 sm:px-6 lg:px-8 py-12", shares ? "max-w-[1680px]" : "max-w-7xl")}>
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          {/* Left: Brand */}
          <div>
            <div className="mb-3">
              <Image
                src="/images/logoBlanco.png"
                alt="We Runners"
                width={980}
                height={656}
                className="h-12 w-auto"
              />
            </div>
            <p className="text-muted text-sm max-w-xs">
              {t("tagline1")}
              <br />
              {t("tagline2")}
            </p>
          </div>

          {/* Right: Socials */}
          <div className="flex items-center gap-4">
            {SOCIAL_LINKS.map(({ name, href, icon }) => (
              <a
                key={name}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-white hover:text-brand-lime transition-colors"
                aria-label={name}
              >
                {icon}
              </a>
            ))}
          </div>
        </div>

        {/* Bottom */}
        <div className="mt-10 pt-6 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-muted/70 text-sm" suppressHydrationWarning>
            © {new Date().getFullYear()} We Runners. {t("rights")}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
            <Link
              href={`${site}/for-clubs`}
              className="text-muted/70 hover:text-foreground/80 transition-colors"
            >
              {t("forClubs")}
            </Link>
            <span className="text-slate-700">·</span>
            <a
              href="https://stats.w3runn3rs.com"
              className="text-muted/70 hover:text-foreground/80 transition-colors"
            >
              {t("stats")}
            </a>
            <span className="text-slate-700">·</span>
            <Link
              href={`${site}/privacy-policy`}
              className="text-muted/70 hover:text-foreground/80 transition-colors"
            >
              {t("privacy")}
            </Link>
            <span className="text-slate-700">·</span>
            <Link
              href={`${site}/terms-of-service`}
              className="text-muted/70 hover:text-foreground/80 transition-colors"
            >
              {t("terms")}
            </Link>
            <span className="text-slate-700">·</span>
            <a
              href="mailto:run@w3runn3rs.com"
              className="text-muted/70 hover:text-foreground/80 transition-colors"
            >
              run@w3runn3rs.com
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
