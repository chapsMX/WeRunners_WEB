import { redirect } from "next/navigation"
import { Figure } from "@/components/shares/Figure"
import { MakeVideo } from "@/components/shares/MakeVideo"
import { RunDetail } from "@/components/shares/RunDetail"
import { getAppTranslator } from "@/lib/app-i18n"
import { requireSharesViewer, sharesClubsLink, sharesLinks } from "@/lib/shares-access"
import { descentOf, maxHeartRateOf } from "@/lib/shares/detail"
import { sharesFormat } from "@/lib/shares/format"
import { cadenceOf } from "@/lib/shares/route"
import { getWeekRuns, localStart } from "@/lib/shares/runs"
import { videoRunOf } from "@/lib/shares/video"

// Running Dashboard's run page, with what every watch gives us.
export default async function SharesRunPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireSharesViewer()
  const [{ t, locale }, runs, link, { id }] = await Promise.all([getAppTranslator("shares"), getWeekRuns(viewer, viewer.now), sharesLinks(), params])
  const at = runs.findIndex((r) => r.id === decodeURIComponent(id))
  // Last week's runs are gone, and their links go back to this week.
  if (at < 0) redirect(link("/"))

  const run = runs[at]
  const { samples } = run
  const format = sharesFormat(locale)
  const start = localStart(run)
  const type = t(`type${run.activityType}`)
  const videoRun = videoRunOf(run, run.title ?? type, format)
  const clubsHref = await sharesClubsLink(viewer, locale)
  const neighbors = [
    { run: runs[at + 1], label: t("detail.older") },
    { run: runs[at - 1], label: t("detail.newer") },
  ]
  const lead = [`${format.dateLong(start)}, ${format.time(start)}`, run.title ? type : null, run.deviceName]

  const cadence = samples && cadenceOf(samples)
  const height = (meters: number) => ({ value: format.height(meters), unit: format.heightUnit })
  const maxHeartRate = samples && maxHeartRateOf(samples)
  const descent = samples && descentOf(samples)
  const more = [
    maxHeartRate != null && { label: t("detail.hrMax"), value: `${maxHeartRate} ${t("bpm")}` },
    descent != null && { label: t("detail.descent"), value: `${format.height(descent)} ${format.heightUnit}` },
    cadence && run.durationSeconds > 0 && {
      label: t("detail.stride"),
      value: `${format.number(run.distanceMeters / ((cadence * run.durationSeconds) / 60), 2)} m`,
    },
  ].filter((row) => !!row)

  return (
    <>
      <nav className="run-nav">
        {/* Full loads on purpose: see RunLink. */}
        <a href={link("/")}>← {t("detail.back")}</a>
        <div>
          {neighbors.map((n) => n.run && (
            <a key={n.label} href={link(`/runs/${encodeURIComponent(n.run.id)}`)}>
              {n.label}
            </a>
          ))}
        </div>
      </nav>
      <header className="head">
        <h1>{run.title ?? type}</h1>
        <p className="soft">{lead.filter(Boolean).join(" · ")}</p>
        {viewer.demo && <p className="demo">{t("demo")}</p>}
        {videoRun && <MakeVideo run={videoRun} sample={viewer.demo} clubsHref={clubsHref} />}
      </header>

      <dl className="figs run-figs">
        <Figure label={t("distance")} value={format.distance(run.distanceMeters)} unit={format.unit} />
        <Figure label={t("time")} value={format.clock(run.durationSeconds)} />
        <Figure label={t("pace")} value={format.pace(run.distanceMeters, run.durationSeconds)} unit={`/${format.unit}`} />
        {run.avgHeartRate != null && <Figure label={t("heartRate")} value={String(run.avgHeartRate)} unit={t("bpm")} />}
        {run.elevationGainMeters != null && <Figure label={t("detail.climb")} {...height(run.elevationGainMeters)} />}
        {cadence && <Figure label={t("detail.cadence")} value={String(Math.round(cadence))} unit={t("detail.spm")} />}
      </dl>

      {samples ? (
        <RunDetail key={run.id} samples={samples} seconds={run.durationSeconds} meters={run.distanceMeters}>
          {more.length > 0 && (
            <section className="run-more">
              <h2>{t("detail.more")}</h2>
              <dl>
                {more.map((row) => (
                  <div key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </RunDetail>
      ) : (
        <p className="soft">{t("detail.noDetail")}</p>
      )}
    </>
  )
}
