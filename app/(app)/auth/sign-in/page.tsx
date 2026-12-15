import { Suspense } from "react"
import Image from "next/image"
import type { Metadata } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { getAppTranslator } from "@/lib/app-i18n"
import AppHeader from "@/components/layout/AppHeader"
import AppFooter from "@/components/layout/AppFooter"
import SignInForm from "./SignInForm"
import { appOpenGraph, appTwitter } from "@/lib/app-share-metadata"
import { getInviteClubFromCookie } from "@/lib/club-invite"

// The tab gets "Sign In" in the app's language; link previews (app.w3runn3rs.com
// is a link people share) get the marketing title instead, in English (bots
// carry no language cookie).
const SHARE_TITLE = "We Runners — Pick your running club, make it count"
const SHARE_DESCRIPTION =
  "The global hub for running clubs. One runner, one club — every kilometer you run counts for yours."

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getAppTranslator("signIn")
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    openGraph: { ...appOpenGraph, title: SHARE_TITLE, description: SHARE_DESCRIPTION },
    twitter: { ...appTwitter, title: SHARE_TITLE, description: SHARE_DESCRIPTION },
  }
}

type Props = { searchParams: Promise<{ callbackUrl?: string | string[] }> }

/**
 * Where to go once signed in: a same-site path only (no "//host" or absolute
 * URLs), and never back into /auth/ (that would loop here).
 */
function safeCallback(value: string | string[] | undefined): string {
  const v = Array.isArray(value) ? value[0] : value
  if (v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") && !v.startsWith("/auth/")) return v
  return "/dashboard"
}

export default async function SignInPage({ searchParams }: Props) {
  // Already signed in (e.g. a landing "Join" CTA) → straight on, not the form.
  const session = await auth.api.getSession({ headers: await headers() })
  if (session) redirect(safeCallback((await searchParams).callbackUrl))

  const [invite, { t }] = await Promise.all([
    // Came through a club invite link → show which club they're joining.
    getInviteClubFromCookie(),
    getAppTranslator("signIn"),
  ])

  return (
    <>
      <AppHeader />

      <main className="relative min-h-screen flex items-center overflow-hidden">
        {/* Background image */}
        <Image
          src="/images/fondoHero.webp"
          alt={t("imageAlt")}
          fill
          priority
          className="object-cover object-center"
        />
        {/* Dark overlay */}
        <div className="absolute inset-0 bg-brand-navy/65" />

        {/* Two-column layout */}
        <div className="relative z-10 w-full max-w-6xl mx-auto px-6 pt-20 pb-16 flex flex-col lg:flex-row items-center justify-center gap-16 min-h-screen">

          {/* Left: brand messaging — desktop only */}
          <div className="hidden lg:flex flex-1 flex-col justify-center">
            <h1 className="text-6xl xl:text-7xl font-extrabold text-white tracking-tight leading-none">
              We Runners
            </h1>
            <p className="text-2xl font-semibold text-brand-green mt-4 leading-snug">
              {t("taglineLine1")}<br />{t("taglineLine2")}
            </p>
            <p className="text-white/65 mt-6 max-w-sm text-lg leading-relaxed">
              {t("intro")}
            </p>

            <ul className="mt-8 space-y-3">
              {[t("points.distance"), t("points.leaderboards"), t("points.loyalty")].map((point) => (
                <li key={point} className="flex items-center gap-3 text-white/80">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-green flex-shrink-0" />
                  {point}
                </li>
              ))}
            </ul>
          </div>

          {/* Right: sign-in card */}
          <div className="w-full max-w-md">
            <Suspense fallback={<div className="h-96 bg-slate-900/80 rounded-2xl animate-pulse" />}>
              <SignInForm inviteClub={invite ? { name: invite.name, logoUrl: invite.logoUrl } : null} />
            </Suspense>
          </div>
        </div>
      </main>

      <AppFooter />
    </>
  )
}
