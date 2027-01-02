import type { ReactNode } from "react"
import { DeviceResultNotice } from "@/components/app/dashboard/DeviceConnect"
import { Device } from "@/components/shares/Device"
import { Figure } from "@/components/shares/Figure"
import { Hero } from "@/components/shares/Hero"
import { HowItWorks } from "@/components/shares/HowItWorks"
import { LitRun, RunLink } from "@/components/shares/RunLink"
import { MakeVideo } from "@/components/shares/MakeVideo"
import { RunMap } from "@/components/shares/RunMap"
import { SignUpTracker } from "@/components/shares/SignUpTracker"
import { Welcome } from "@/components/shares/Welcome"
import { getAppTranslator } from "@/lib/app-i18n"
import { parseGarminResult } from "@/lib/garmin/results"
import { parsePolarResult } from "@/lib/polar/results"
import { newSharesAccount, requireSharesViewer, sharesClubsLink, sharesLinks, type SharesViewer } from "@/lib/shares-access"
import { sharesFormat } from "@/lib/shares/format"
import { pathOf } from "@/lib/shares/route"
import { getWeekRuns, localStart, type WeekRun } from "@/lib/shares/runs"
import { videoRunOf } from "@/lib/shares/video"
import { offsetOf, weekEnd } from "@/lib/shares/week"
import { parseSuuntoResult } from "@/lib/suunto/results"

const DAY_MS = 86_400_000

const totalMeters = (runs: { distanceMeters: number }[]) => runs.reduce((sum, r) => sum + r.distanceMeters, 0)

// Running Dashboard's home, for the week: what Shares is, the latest run on its
// map and the days of the week. Each run has its own page (runs/[id]).
export default async function SharesHome({ searchParams }: { searchParams: Promise<Query> }) {
  const viewer = await requireSharesViewer()
  const { now } = viewer
  const [{ t, locale }, runs, link] = await Promise.all([getAppTranslator("shares"), getWeekRuns(viewer, now), sharesLinks()])
  const query = await searchParams
  const signUp = await newSharesAccount(viewer)
  const notice = viewer.guest ? null : (
    <>
      {signUp && <SignUpTracker userId={viewer.id} method={signUp} />}
      <ConnectResult query={query} />
    </>
  )
  if (runs.length === 0) {
    // New here: explain Shares once, but not over the result of connecting a watch.
    const explain = !viewer.demo && !(query.garmin || query.polar || query.suunto)
    return <EmptyWeek viewer={viewer} notice={notice} explain={explain} />
  }

  const format = sharesFormat(locale)
  const run = runs[0]
  const hrefOf = (r: WeekRun) => link(`/runs/${encodeURIComponent(r.id)}`)
  const titleOf = (r: WeekRun) => r.title ?? t(`type${r.activityType}`)
  const routes = runs.map((r) => ({ id: r.id, sec: r.durationSeconds, path: pathOf(r.samples) }))
  const hasRoute = routes.some((r) => r.id === run.id && r.path)

  const videoRun = videoRunOf(run, titleOf(run), format)
  const clubsHref = await sharesClubsLink(viewer, locale)

  const labelOf = (r: WeekRun) =>
    `${format.dateTime(localStart(r))}: ${titleOf(r)}, ${format.distance(r.distanceMeters)} ${format.unit}`

  // Sunday to Saturday where the runner is now.
  const offset = offsetOf(viewer.timezone, now)
  const weekStart = weekEnd(now, offset).getTime() - 7 * DAY_MS
  const sunday = weekStart + offset * 1000
  const today = Math.floor((now.getTime() - weekStart) / DAY_MS)
  const days = Array.from({ length: 7 }, (_, i) => ({
    date: new Date(sunday + i * DAY_MS),
    runs: runs.filter((r) => localStart(r).getUTCDay() === i),
  }))
  const longestDay = Math.max(1, ...days.map((d) => totalMeters(d.runs)))

  return (
    <LitRun>
      {viewer.guest ? <Hero /> : <Intro viewer={viewer} />}
      {notice}

      <div id="sample" className={`grid-home ${hasRoute ? "" : "flat"}`}>
        <div className="side">
          <section>
            <h2>{titleOf(run)}</h2>
            <dl className="figs">
              <Figure label={t("distance")} value={format.distance(run.distanceMeters)} unit={format.unit} />
              <Figure label={t("time")} value={format.clock(run.durationSeconds)} />
              <Figure label={t("pace")} value={format.pace(run.distanceMeters, run.durationSeconds)} unit={`/${format.unit}`} />
              {run.avgHeartRate != null && <Figure label={t("heartRate")} value={String(run.avgHeartRate)} unit={t("bpm")} />}
            </dl>
            <p className="soft">
              {t("latest")} · {format.dateLong(localStart(run))}
            </p>
            {videoRun && <MakeVideo run={videoRun} sample={viewer.demo} clubsHref={clubsHref} />}
          </section>

          <section>
            <div className="wk-head">
              <h2>{t(viewer.guest ? "guest.weekTitle" : "weekTitle")}</h2>
              <p className="quiet">
                {format.dayMonth(days[0].date)} – {format.dayMonth(days[6].date)}
              </p>
            </div>
            <p className="wk">
              <b>{format.distance(totalMeters(runs), 1)}</b> {format.unit} <span>{t("weekRuns", { count: runs.length })}</span>
            </p>
            <div className="days">
              {days.map((day, i) => (
                <div key={i} data-today={i === today || undefined}>
                  <Day runs={day.runs} longest={longestDay} letter={format.weekday(day.date)} number={(m) => format.distance(m, 1)} label={labelOf} href={hrefOf} current={run} />
                </div>
              ))}
            </div>
            <p className="quiet">
              {t("pickRun")} {t("reset")}
            </p>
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

      {viewer.guest ? <Welcome /> : !viewer.demo && <Device viewer={viewer} />}
    </LitRun>
  )
}

type DayProps = {
  /** Latest first, as they come. */
  runs: WeekRun[]
  longest: number
  letter: string
  number: (meters: number) => string
  label: (run: WeekRun) => string
  href: (run: WeekRun) => string
  current: WeekRun
}

/** A day's bar. It opens its run; with several, each has its own stretch of the bar. */
function Day({ runs, longest, letter, number, label, href, current }: DayProps) {
  const total = <em>{runs.length > 0 && number(totalMeters(runs))}</em>
  const height = (run: WeekRun, min: number) => Math.max(min, (run.distanceMeters / longest) * 100)

  if (runs.length < 2) {
    const [run] = runs
    const bar = (
      <>
        {total}
        <div>
          <i style={run && { height: `${height(run, 8)}%` }} />
        </div>
        <span>{letter}</span>
      </>
    )
    return run ? (
      <RunLink id={run.id} href={href(run)} current={run === current} label={label(run)}>
        {bar}
      </RunLink>
    ) : (
      bar
    )
  }

  // Tall enough to be tapped, without growing past the chart.
  const heights = runs.map((run) => height(run, 20))
  const scale = Math.min(1, 100 / heights.reduce((sum, h) => sum + h, 0))
  const below = heights.slice(1).reduce((sum, h) => sum + h * scale, 0)
  return (
    <>
      {total}
      <div className="split">
        {runs.map((run, i) => {
          // The latest run is on top and also takes the taps above the bar.
          const own = heights[i] * scale
          const room = i === 0 ? 100 - below : own
          return (
            <RunLink key={run.id} id={run.id} href={href(run)} current={run === current} label={label(run)} style={{ height: `${room}%` }}>
              <i style={{ height: `${(own / room) * 100}%` }} />
            </RunLink>
          )
        })}
      </div>
      <span>{letter}</span>
    </>
  )
}

/** What Shares is and what happens to its data. */
async function Intro({ viewer, explain = false }: { viewer: SharesViewer; explain?: boolean }) {
  const { t } = await getAppTranslator("shares")
  return (
    <header className="head">
      <h1>
        {t("introTitle")}{" "}
        <span className="beta">{t("beta")}</span>
      </h1>
      <p className="intro">{t("introText")}</p>
      <p className="intro">{t("introData")}</p>
      <HowItWorks canConnect={!viewer.connectedProvider && !viewer.demo} autoOpen={explain} />
      {viewer.demo && <p className="demo">{t("demo")}</p>}
    </header>
  )
}

type Query = Record<string, string | string[] | undefined>

/** How connecting a watch went, once, on the way back from the provider. */
function ConnectResult({ query }: { query: Query }) {
  const garmin = parseGarminResult(query.garmin)
  const polar = parsePolarResult(query.polar)
  const suunto = parseSuuntoResult(query.suunto)
  return (
    <>
      {garmin && <DeviceResultNotice provider="garmin" result={garmin} />}
      {polar && <DeviceResultNotice provider="polar" result={polar} />}
      {suunto && <DeviceResultNotice provider="suunto" result={suunto} />}
    </>
  )
}

async function EmptyWeek({ viewer, notice, explain }: { viewer: SharesViewer; notice: ReactNode; explain: boolean }) {
  const { t } = await getAppTranslator("shares")
  return (
    <>
      <Intro viewer={viewer} explain={explain} />
      {notice}
      <section className="empty">
        <h2>{t("emptyTitle")}</h2>
        {(viewer.connectedProvider || viewer.demo) && <p className="soft">{t("emptyText")}</p>}
      </section>
      {!viewer.demo && <Device viewer={viewer} />}
    </>
  )
}
