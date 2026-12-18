"use client"

import { useLocale, useTranslations } from "next-intl"
import {
  daysSince,
  formatDistance,
  formatDuration,
  formatPace,
  formatShortDate,
} from "@/lib/format"
import type { ActivityRow } from "@/lib/dashboard-data"
import { ActivityIcon } from "../icons"
import Link from "next/link"
import { APP_URL, runShareLinks } from "@/lib/share"

const runPath = (a: { id: string; shortId: string | null }) => (a.shortId ? `/r/${a.shortId}` : `/runs/${a.id}`)
import { ShareButtons } from "../ShareButtons"

// Plataformas de origen — marcas que no se traducen (MANUAL sí, vía i18n).
const SOURCE_LABEL: Record<string, string> = {
  GARMIN: "Garmin",
  POLAR: "Polar",
  SUUNTO: "Suunto",
  COROS: "Coros",
  STRAVA: "Strava",
  APPLE_HEALTH: "Apple",
  GOOGLE_FIT: "Google Fit",
}

export function RecentActivities({
  activities,
  clubName,
}: {
  activities: ActivityRow[]
  /** Runner's current club — used in the share when the run itself didn't count for one. */
  clubName: string | null
}) {
  const t = useTranslations("dashboard.recent")
  const locale = useLocale()

  function dateLabel(date: Date): string {
    const days = daysSince(date)
    if (days <= 0) return t("today")
    if (days === 1) return t("yesterday")
    if (days < 7) return t("daysAgo", { days })
    return formatShortDate(date, locale)
  }

  return (
    <section>
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
        {t("title")}
      </h3>

      {activities.length === 0 ? (
        <div className="border border-dashed border-line bg-surface-alt/30 p-8 text-center">
          <ActivityIcon size={26} className="mx-auto text-muted" />
          <p className="mt-3 text-sm font-semibold text-foreground">{t("emptyTitle")}</p>
          <p className="mt-1 text-sm text-muted">{t("emptyBody")}</p>
        </div>
      ) : (
        // Layout follows the card's width (container query), not the viewport: the
        // card is narrow on phones and also in the two-column dashboard (lg).
        // Narrow (< @2xl): two lines — [icon · title + meta] [distance], then
        // pace · time with the share buttons on the right (lined up with the
        // title once the card has room, @sm). Wide (≥ @2xl): the two lines
        // dissolve (`contents`) into one row with pace and time in columns.
        <ul className="@container divide-y divide-line overflow-hidden border border-line bg-surface-alt/40">
          {activities.map((a) => {
            const pace = formatPace(a.avgPaceSecPerKm)
            const time = formatDuration(a.durationSeconds)
            const dist = formatDistance(a.distanceMeters)
            const club = a.clubName ?? clubName
            return (
              <li
                key={a.id}
                className="flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-surface-alt @2xl:flex-row @2xl:items-center @2xl:gap-4"
              >
                <div className="flex min-w-0 items-center gap-3 @2xl:contents">
                  {/* Tap target: icon + title + meta. Share buttons stay outside (no <a> in <a>). */}
                  <Link href={runPath(a)} className="group flex min-w-0 flex-1 items-center gap-3 @2xl:gap-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-brand-green/10 text-brand-green">
                      <ActivityIcon size={18} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-foreground transition-colors group-hover:text-brand-green">
                        {a.title || t("defaultTitle")}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {dateLabel(a.date)} · {SOURCE_LABEL[a.source] ?? t("manual")}
                      </span>
                    </span>
                  </Link>

                  <div className="hidden text-right @2xl:block">
                    <p className="text-xs text-muted">{t("pace")}</p>
                    <p className="whitespace-nowrap text-sm font-medium text-foreground">{pace}</p>
                  </div>

                  <div className="hidden text-right @2xl:block">
                    <p className="text-xs text-muted">{t("time")}</p>
                    <p className="whitespace-nowrap text-sm font-medium text-foreground">{time}</p>
                  </div>

                  <p className="shrink-0 whitespace-nowrap text-right text-base font-bold text-foreground @2xl:min-w-20">{dist}</p>
                </div>

                <div className="flex min-w-0 items-center gap-3 @2xl:contents">
                  {/* Narrow only: pace · time (icon 40px + gap 12px = 52px indent). */}
                  <p className="min-w-0 flex-1 truncate text-xs text-muted @sm:pl-[52px] @2xl:hidden">
                    <span className="sr-only">{t("pace")}: </span>
                    {pace} · <span className="sr-only">{t("time")}: </span>
                    {time}
                  </p>

                  <ShareButtons
                    // The link is the run's card page: its preview shows the route + stats.
                    links={runShareLinks(
                      club ? t("shareText", { dist, club }) : t("shareTextNoClub", { dist }),
                      `${APP_URL}${runPath(a)}`,
                      "share_user"
                    )}
                    labels={{ x: t("shareX"), facebook: t("shareFacebook"), farcaster: t("shareFarcaster"), quilcast: t("shareQuilcast") }}
                    track={{ contentType: "run", itemId: a.id }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

