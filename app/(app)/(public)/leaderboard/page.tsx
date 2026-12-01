import type { Metadata } from "next"
import { headers } from "next/headers"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { getAppLocale } from "@/lib/app-i18n"
import { shareMetadata } from "@/lib/app-share-metadata"
import en from "@/messages/en.json"
import es from "@/messages/es.json"
import {
  getClubLeaderboard,
  getLeaderboardMonths,
  getMonthLeaderboard,
  parseLeaderboardMonth,
  parseLeaderboardPeriod,
} from "@/lib/leaderboard"
import { ClubLeaderboardView } from "@/components/app/leaderboard/ClubLeaderboardView"

type SearchParams = Promise<{ period?: string | string[]; month?: string | string[]; lang?: string | string[] }>

const monthName = (start: Date, locale: string) =>
  start.toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" })

// Link previews have no cookie: shared links carry ?lang=es for the Spanish card.
// ?month=YYYY-MM (a closed month) is its own page: final standings + card.
export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const { lang, month: monthParam } = await searchParams
  const locale = lang === "es" || lang === "en" ? lang : await getAppLocale()
  const t = (locale === "es" ? es : en).leaderboard
  const month = parseLeaderboardMonth(monthParam)
  if (month) {
    const name = monthName(month.start, locale)
    const title = t.metaTitleMonth.replace("{month}", name)
    const description = t.metaDescriptionMonth.replace("{month}", name)
    return {
      title,
      description,
      alternates: { canonical: `/leaderboard?month=${month.key}` },
      ...shareMetadata({ title, description, image: `/api/og/leaderboard?lang=${locale}&month=${month.key}` }),
    }
  }
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: "/leaderboard" }, // drops ?lang / ?period; app host even when served on www
    ...shareMetadata({ title: t.metaTitle, description: t.metaDescription, image: `/api/og/leaderboard?lang=${locale}` }),
  }
}

// Global club leaderboard — public and shareable (see middleware).
export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: SearchParams
}) {
  const params = await searchParams
  const period = parseLeaderboardPeriod(params.period)
  const month = parseLeaderboardMonth(params.month)
  const session = await auth.api.getSession({ headers: await headers() })
  const [board, months, membership] = await Promise.all([
    month ? getMonthLeaderboard(month) : getClubLeaderboard(period),
    getLeaderboardMonths(),
    session
      ? prisma.clubMembership.findUnique({ where: { activeUserId: session.user.id }, select: { clubId: true } })
      : Promise.resolve(null),
  ])

  return (
    <ClubLeaderboardView
      board={board}
      months={months.map((m) => m.key)}
      myClubId={membership?.clubId ?? null}
    />
  )
}
