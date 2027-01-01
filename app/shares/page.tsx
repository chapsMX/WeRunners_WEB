import type { ReactNode } from "react"
import { BRANDS, BrandLogo, type Brand } from "@/components/brand-logos"
import { getAppTranslator } from "@/lib/app-i18n"
import { dashboardUrl } from "@/lib/app-links"
import { distanceIn, formatDuration } from "@/lib/format"
import { buildRouteShape } from "@/lib/routes"
import { requireSharesUser } from "@/lib/shares-access"
import { getWeekRuns, type WeekRun } from "@/lib/shares/runs"

const asBrand = (provider: string | null | undefined): Brand | null =>
  BRANDS.find((b) => b === provider?.toLowerCase()) ?? null

const FEET_PER_METER = 3.28084

/** Miles in English, kilometers in Spanish. */
function formatters(locale: string) {
  // Plain "es" is Spain's: decimal comma and 24 h clock.
  const region = locale === "es" ? "es-MX" : "en-US"
  const number = (value: number, decimals: number) =>
    value.toLocaleString(region, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
  return {
    distance: (meters: number) => {
      const { value, unit } = distanceIn(locale, meters)
      return `${number(value, 2)} ${unit}`
    },
    pace: (meters: number, seconds: number) => {
      const { value, unit } = distanceIn(locale, meters)
      if (value <= 0 || seconds <= 0) return "—"
      const perUnit = Math.round(seconds / value)
      return `${Math.floor(perUnit / 60)}:${String(perUnit % 60).padStart(2, "0")} /${unit}`
    },
    climb: (meters: number) => (locale === "en" ? `${number(meters * FEET_PER_METER, 0)} ft` : `${number(meters, 0)} m`),
    // The run's own local time, wherever it was.
    date: (run: WeekRun, style: "long" | "short") =>
      new Date(run.startedAt.getTime() + run.startTimeOffsetSeconds * 1000).toLocaleString(region, {
        timeZone: "UTC", weekday: style, day: "numeric", month: style, hour: "numeric", minute: "2-digit",
      }),
  }
}

function RouteLine({ run, className, empty = null }: { run: WeekRun; className: string; empty?: ReactNode }) {
  const { lat, lon } = run.samples ?? {}
  const shape =
    lat && lon ? buildRouteShape(lat.flatMap((y, i) => (y != null && lon[i] != null ? [{ lat: y, lon: lon[i] }] : []))) : null
  if (!shape) return empty
  return (
    <svg viewBox={`-20 -20 ${shape.width + 40} ${shape.height + 40}`} className={className} aria-hidden="true">
      <path d={shape.path} fill="none" stroke="currentColor" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-white/60">{label}</dt>
      <dd className="mt-0.5 text-xl font-bold tabular-nums">{value}</dd>
    </div>
  )
}

// Stage 2: the runs of the week as they arrive. Videos come next.
export default async function SharesHome() {
  const user = await requireSharesUser()
  const [{ t, locale }, runs] = await Promise.all([getAppTranslator("shares"), getWeekRuns(user)])
  const format = formatters(locale)
  const brand = asBrand(user.connectedProvider)
  const firstName = user.name.trim().split(/\s+/)[0]
  const [latest] = runs
  const meters = runs.reduce((sum, run) => sum + run.distanceMeters, 0)
  const seconds = runs.reduce((sum, run) => sum + run.durationSeconds, 0)
  const titleOf = (run: WeekRun) => run.title ?? t(`type${run.activityType}`)

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl font-bold tracking-tight">{firstName ? t("hello", { name: firstName }) : t("helloNoName")}</h1>
        <p className="mt-3 max-w-md text-white/70">{t("intro")}</p>
        {user.demo && <p className="mt-4 inline-block border border-brand-green px-2.5 py-1 text-sm text-brand-green">{t("demo")}</p>}
      </div>

      {latest ? (
        <>
          <section className="border border-line bg-brand-navy/40 p-5">
            <h2 className="text-sm text-white/60">{t("latest")}</h2>
            <p className="mt-1 text-xl font-bold">{titleOf(latest)}</p>
            <p className="text-sm text-white/70">{format.date(latest, "long")}</p>
            <div className="my-6 flex h-64 items-center justify-center text-brand-green">
              <RouteLine
                run={latest}
                className="h-full w-full"
                empty={<p className="text-sm text-white/60">{t(latest.activityType === "TREADMILL" ? "noRoute" : "noGps")}</p>}
              />
            </div>
            <p className="text-5xl font-bold tracking-tight tabular-nums">{format.distance(latest.distanceMeters)}</p>
            <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label={t("time")} value={formatDuration(latest.durationSeconds)} />
              <Stat label={t("pace")} value={format.pace(latest.distanceMeters, latest.durationSeconds)} />
              {latest.avgHeartRate != null && <Stat label={t("heartRate")} value={`${latest.avgHeartRate} bpm`} />}
              {latest.elevationGainMeters != null && <Stat label={t("elevation")} value={format.climb(latest.elevationGainMeters)} />}
            </dl>
            {latest.deviceName && <p className="mt-5 text-sm text-white/60">{latest.deviceName}</p>}
          </section>

          <section>
            <h2 className="text-sm text-white/60">{t("weekTitle")}</h2>
            <p className="mt-1 text-3xl font-bold tabular-nums">{format.distance(meters)}</p>
            <p className="mt-1 text-white/70">
              {t("weekRuns", { count: runs.length })} · {formatDuration(seconds)}
            </p>
            <h3 className="sr-only">{t("allRuns")}</h3>
            <ul className="mt-5 divide-y divide-line border-y border-line">
              {runs.map((run) => (
                <li key={run.id} className="flex items-center gap-4 py-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center text-brand-green">
                    <RouteLine run={run} className="h-full w-full" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{titleOf(run)}</p>
                    <p className="text-sm text-white/60">{format.date(run, "short")}</p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="font-bold">{format.distance(run.distanceMeters)}</p>
                    <p className="text-sm text-white/60">{formatDuration(run.durationSeconds)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-white/60">{t("reset")}</p>
          </section>
        </>
      ) : (
        <section className="border border-line bg-brand-navy/40 p-5">
          <h2 className="text-xl font-bold">{t("emptyTitle")}</h2>
          {(brand || user.demo) && <p className="mt-2 text-white/70">{t("emptyText")}</p>}
        </section>
      )}

      {!user.demo && (
        <section className="border border-line bg-brand-navy/40 p-5">
          <h2 className="text-sm text-white/60">{t("deviceTitle")}</h2>
          {brand ? (
            <>
              <div className="mt-3">
                <BrandLogo brand={brand} textHeight={18} />
              </div>
              <p className="mt-3 text-sm text-white/70">{t("deviceReady")}</p>
            </>
          ) : (
            <>
              <p className="mt-2">{t("deviceNone")}</p>
              <a href={dashboardUrl} className="mt-4 inline-block bg-brand-green px-5 py-3 font-bold text-slate-900 transition-colors hover:bg-brand-emerald">
                {t("deviceConnect")}
              </a>
            </>
          )}
        </section>
      )}
    </div>
  )
}
