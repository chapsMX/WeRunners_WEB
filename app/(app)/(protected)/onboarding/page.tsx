import type { Metadata } from "next"
import Image from "next/image"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { getAppLocale } from "@/lib/app-i18n"
import { getSelectableClubs } from "@/lib/clubs"
import { applyOwnerInvite } from "@/lib/club-owners"
import { inviteClubIdFromCookie } from "@/lib/club-invite"
import AppHeader from "@/components/layout/AppHeader"
import AppFooter from "@/components/layout/AppFooter"
import { OnboardingForm } from "./OnboardingForm"

/** Sugiere un username a partir del nombre/email (solo como valor inicial editable). */
function suggestUsername(name?: string | null, email?: string | null): string {
  const base = (name || email?.split("@")[0] || "").toLowerCase()
  const cleaned = base.replace(/[^a-z0-9_]/g, "").slice(0, 20)
  return cleaned.length >= 3 ? cleaned : ""
}

export const metadata: Metadata = {
  title: "Welcome · We Runners",
}

export default async function OnboardingPage() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/auth/sign-in")

  // Picked as a club owner before signing up → join that club now.
  await prisma.$transaction((tx) => applyOwnerInvite(tx, session.user.id, session.user.email))

  const [user, clubs, locale, membership, cookieInvite, waitlist] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { onboardingCompletedAt: true, username: true, preferredUnit: true },
    }),
    getSelectableClubs(),
    getAppLocale(),
    prisma.clubMembership.findUnique({
      where: { activeUserId: session.user.id },
      select: { club: { select: { name: true, logoUrl: true, freeSwitch: true, ownerId: true } } },
    }),
    inviteClubIdFromCookie(),
    // Invite recorded by the beta gate: covers finishing onboarding on another device.
    prisma.waitlistEntry.findUnique({
      where: { email: session.user.email.trim().toLowerCase() },
      select: { inviteClubId: true },
    }),
  ])

  // Ya completó onboarding → directo al dashboard.
  if (user?.onboardingCompletedAt) {
    redirect("/dashboard")
  }

  const suggested = user?.username ?? suggestUsername(session.user.name, session.user.email)

  // Came through a club invite link → that club preselected (if it's still selectable).
  const inviteId = cookieInvite ?? waitlist?.inviteClubId ?? null
  const invitedClub = !membership && inviteId && clubs.some((c) => c.id === `club:${inviteId}`) ? `club:${inviteId}` : null

  return (
    <>
      <AppHeader />

      {/* Same look as the sign-in / waiting screens */}
      <main className="relative min-h-screen overflow-hidden">
        <Image
          src="/images/fondoHero.webp"
          alt="We Runners runners"
          fill
          priority
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-brand-navy/70" />

        <div className="relative z-10 mx-auto w-full max-w-xl px-4 pt-28 pb-16">
          <OnboardingForm
            name={session.user.name ?? null}
            suggestedUsername={suggested}
            defaultUnit={user?.preferredUnit === "MILES" ? "MILES" : "KM"}
            defaultLocale={locale}
            clubs={clubs}
            assignedClub={
              membership && {
                name: membership.club.name,
                logoUrl: membership.club.logoUrl,
                note: membership.club.ownerId === session.user.id ? "clubAssigned" : membership.club.freeSwitch ? "clubAddedFree" : "clubAdded",
              }
            }
            invitedClub={invitedClub}
          />
        </div>
      </main>

      <AppFooter />
    </>
  )
}
