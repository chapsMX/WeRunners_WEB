import { BRANDS, BrandLogo, type Brand } from "@/components/brand-logos"
import { RouteThumb } from "@/components/shares/RouteThumb"
import { LitRun, RunLink } from "@/components/shares/RunLink"
import { RunMap } from "@/components/shares/RunMap"
import { getAppTranslator } from "@/lib/app-i18n"
import { dashboardUrl } from "@/lib/app-links"
import { requireSharesUser } from "@/lib/shares-access"
import { compare } from "@/lib/shares/compare"
import { sharesFormat } from "@/lib/shares/format"
import { pathOf } from "@/lib/shares/route"
import { getHistory, getWeekRuns, type WeekRun } from "@/lib/shares/runs"
import { offsetOf, weekEnd } from "@/lib/shares/week"

const DAY_MS = 86_400_000

const asBrand = (provider: string | null | undefined): Brand | null =>
  BRANDS.find((b) => b === provider?.toLowerCase()) ?? null

/** The run's own wall clock, wherever it was, in the UTC fields of a Date. */
const localStart = (run: WeekRun) => new Date(run.startedAt.getTime() + run.startTimeOffsetSeconds * 1000)
const totalMeters = (runs: { distanceMeters: number }[]) => runs.reduce((sum, r) => sum + r.distanceMeters, 0)

// Running Dashboard's home, for the week: one run on its map (the latest, or the
// one picked with ?run=), how it went, and the days of the week.
export default async function SharesHome({ searchParams }: { searchParams: Promise<{ run?: string | string[] }> }) {
  const user = await requireSharesUser()
  const now = new Date()
  const [{ t, locale }, runs, { run: picked }] = await Promise.all([getAppTranslator("shares"), getWeekRuns(user, now), searchParams])
  if (runs.length === 0) return <EmptyWeek provider={user.connectedProvider} demo={user.demo} />

  const format = sharesFormat(locale)
  const run = runs.find((r) => r.id === picked) ?? runs[0]
  const history = await getHistory(user, now)
  const { headline, against } = compare(run, history)
  const titleOf = (r: WeekRun) => r.title ?? t(`type${r.activityType}`)
  const routes = runs.map((r) => ({ id: r.id, sec: r.durationSeconds, path: pathOf(r.samples) }))
  const hasRoute = routes.some((r) => r.id === run.id && r.path)

  const parts: string[] = []
  if (against) {
    const gap = format.paceGap(against.secondsPerMeter)
    parts.push(gap.seconds === 0 ? t("samePace") : t(against.secondsPerMeter < 0 ? "faster" : "slower", { gap: gap.text }))
    const hr = against.heartRate
    if (hr != null) parts.push(hr === 0 ? t("hrSame") : t(hr > 0 ? "hrUp" : "hrDown", { n: Math.abs(hr) }))
  }

  // Sunday to Saturday where the runner is now.
  const offset = offsetOf(user.timezone, now)
  const weekStart = weekEnd(now, offset).getTime() - 7 * DAY_MS
  const sunday = weekStart + offset * 1000
  const today = Math.floor((now.getTime() - weekStart) / DAY_MS)
  const days = Array.from({ length: 7 }, (_, i) => ({
    date: new Date(sunday + i * DAY_MS),
    runs: runs.filter((r) => localStart(r).getUTCDay() === i),
  }))
  const longestDay = Math.max(1, ...days.map((d) => totalMeters(d.runs)))
  const lastFour = history.filter((r) => r.startedAt.getTime() < weekStart && r.startedAt.getTime() >= weekStart - 28 * DAY_MS)
  // An average needs the four weeks: someone who just started has none yet.
  const hasFourWeeks = history.some((r) => r.startedAt.getTime() < weekStart - 21 * DAY_MS)

  return (
    <LitRun>
      <header className="head">
        <p className="quiet">
          {t(run === runs[0] ? "latest" : "thisRun")} · {format.dateLong(localStart(run))}
        </p>
        <h1>{t(`headline.${headline}`)}</h1>
        {user.demo && <p className="demo">{t("demo")}</p>}
      </header>

      <div className={`grid-home ${hasRoute ? "" : "flat"}`}>
        <div className="side">
          <section>
            <h2>{titleOf(run)}</h2>
            <dl className="figs">
              <Figure label={t("distance")} value={format.distance(run.distanceMeters)} unit={format.unit} />
              <Figure label={t("time")} value={format.clock(run.durationSeconds)} />
              <Figure label={t("pace")} value={format.pace(run.distanceMeters, run.durationSeconds)} unit={`/${format.unit}`} />
              {run.avgHeartRate != null && <Figure label={t("heartRate")} value={String(run.avgHeartRate)} unit={t("bpm")} />}
            </dl>
            {against && <p className="soft">{t("against", { count: against.runs, parts: parts.join(", ") })}</p>}
            {run.deviceName && <p className="quiet">{run.deviceName}</p>}
          </section>

          <section>
            <div className="wk-head">
              <h2>{t("weekTitle")}</h2>
              <p className="quiet">
                {format.dayMonth(days[0].date)} – {format.dayMonth(days[6].date)}
              </p>
            </div>
            <p className="wk">
              <b>{format.distance(totalMeters(runs), 1)}</b> {format.unit} <span>{t("weekRuns", { count: runs.length })}</span>
            </p>
            <div className="days">
              {days.map((day, i) => {
                const meters = totalMeters(day.runs)
                const bar = (
                  <>
                    <em>{meters > 0 && format.distance(meters, 1)}</em>
                    <div>
                      <i style={meters > 0 ? { height: `${Math.max(8, (meters / longestDay) * 100)}%` } : undefined} />
                    </div>
                    <span>{format.weekday(day.date)}</span>
                  </>
                )
                const [first] = day.runs
                return (
                  <div key={i} data-today={i === today || undefined}>
                    {first ? (
                      <RunLink
                        id={first.id}
                        current={day.runs.includes(run)}
                        label={`${format.dayMonth(day.date)}: ${titleOf(first)}, ${format.distance(meters)} ${format.unit}`}
                      >
                        {bar}
                      </RunLink>
                    ) : (
                      bar
                    )}
                  </div>
                )
              })}
            </div>
            {hasFourWeeks && (
              <p className="quiet">{t("weekAverage", { distance: `${format.distance(totalMeters(lastFour) / 4, 1)} ${format.unit}` })}</p>
            )}
          </section>
        </div>

        {hasRoute && run.samples && (
          <div className="map-box">
            <RunMap
              key={run.id}
              samples={run.samples}
              seconds={run.durationSeconds}
              meters={run.distanceMeters}
              others={routes.filter((r) => r.id !== run.id)}
            />
          </div>
        )}
      </div>

      <section className="list">
        <h2>{t("allRuns")}</h2>
        <ul>
          {runs.map((r, i) => (
            <li key={r.id}>
              <RunLink id={r.id} className="line" current={r === run}>
                <RouteThumb path={routes[i].path} size={40} />
                <span>
                  <b>{titleOf(r)}</b>
                  <small>{format.dateTime(localStart(r))}</small>
                </span>
                <span>
                  <b>{format.distance(r.distanceMeters)} {format.unit}</b>
                  <small>
                    {format.clock(r.durationSeconds)} · {format.pace(r.distanceMeters, r.durationSeconds)} /{format.unit}
                  </small>
                </span>
              </RunLink>
            </li>
          ))}
        </ul>
        <p className="quiet mt-4">{t("reset")}</p>
      </section>
    </LitRun>
  )
}

function Figure({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value}
        {unit && <small> {unit}</small>}
      </dd>
    </div>
  )
}

async function EmptyWeek({ provider, demo }: { provider: string | null; demo: boolean }) {
  const { t } = await getAppTranslator("shares")
  const brand = asBrand(provider)
  return (
    <>
      <header className="head">
        <p className="quiet">{t("weekTitle")}</p>
        <h1>{t("emptyTitle")}</h1>
        {(brand || demo) && <p className="soft">{t("emptyText")}</p>}
      </header>
      {!demo && (
        <section className="box">
          <h2>{t("deviceTitle")}</h2>
          {brand ? (
            <>
              <div className="my-4">
                <BrandLogo brand={brand} textHeight={18} />
              </div>
              <p className="soft">{t("deviceReady")}</p>
            </>
          ) : (
            <>
              <p className="soft">{t("deviceNone")}</p>
              <a href={dashboardUrl} className="btn">
                {t("deviceConnect")}
              </a>
            </>
          )}
        </section>
      )}
    </>
  )
}
