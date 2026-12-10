import type { Metadata } from "next"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { getDashboardData } from "@/lib/dashboard-data"
import { DashboardView } from "@/components/app/dashboard/DashboardView"
import { parseGarminResult } from "@/lib/garmin/results"
import { parsePolarResult } from "@/lib/polar/results"
import { parseSuuntoResult } from "@/lib/suunto/results"
import { OnboardingTracker } from "@/components/app/OnboardingTracker"
import { FirstActivityTracker } from "@/components/app/FirstActivityTracker"
import { firstActivityToTrack } from "@/lib/first-activity"
import { prisma } from "@/lib/prisma"
import { parseOnboardingSignals, type TrackingSearchParams } from "@/lib/onboarding-tracking"

export const metadata: Metadata = {
  title: "Dashboard · We Runners",
  description: "Your runs, your club's monthly ranking and your numbers on We Runners.",
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ garmin?: string | string[]; polar?: string | string[]; suunto?: string | string[] } & TrackingSearchParams>
}) {
  const session = await auth.api.getSession({ headers: await headers() })
  const [data, params, firstActivityProvider] = await Promise.all([
    getDashboardData(session!.user.id),
    searchParams,
    firstActivityToTrack(prisma, session!.user.id),
  ])

  const firstName = (session?.user?.name ?? "").split(" ")[0] || "Runner"

  const signals = parseOnboardingSignals(params)

  return (
    <>
      {signals && <OnboardingTracker signals={signals} />}
      {firstActivityProvider && <FirstActivityTracker provider={firstActivityProvider} />}
      <DashboardView
        data={data}
        firstName={firstName}
        garminResult={parseGarminResult(params.garmin)}
        polarResult={parsePolarResult(params.polar)}
        suuntoResult={parseSuuntoResult(params.suunto)}
      />
    </>
  )
}
