"use client"

import { useLocale, useTranslations } from "next-intl"
import { useEffect, useMemo, useRef, useState } from "react"
import { milestones, pathOf, stepsAlong, type MapRun } from "@/lib/shares/route"
import type { RunSamples } from "@/lib/shares/samples"
import { hasWebGL } from "./map/stage"
import { StepStage } from "./map/steps"
import { RouteThumb } from "./RouteThumb"
import { useLitRun } from "./RunLink"

const METERS_PER_MILE = 1609.344

type Props = {
  samples: RunSamples
  seconds: number
  meters: number
  /** The other runs of the week, faint behind this one. */
  others: MapRun[]
}

/** The run made of its own steps, falling on the streets where it happened. */
export function StepMap({ samples, seconds, meters, others }: Props) {
  const t = useTranslations("shares.map")
  const locale = useLocale()
  const lit = useLitRun()
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<StepStage | null>(null)
  const [webgl] = useState(hasWebGL)
  const [near, setNear] = useState(0)
  const [ghosts, setGhosts] = useState(true)
  const [streets, setStreets] = useState<boolean | null>(null)
  const steps = useMemo(() => stepsAlong(samples, seconds, meters), [samples, seconds, meters])

  useEffect(() => {
    if (!webgl || !host.current) return
    const small = host.current.clientWidth < 600
    const s = new StepStage(host.current, small ? { top: 44, right: 22, bottom: 74, left: 22 } : { top: 40, right: 40, bottom: 62, left: 40 })
    s.onStreets = setStreets
    stage.current = s
    return () => {
      s.dispose()
      stage.current = null
    }
  }, [webgl])

  useEffect(() => {
    if (!steps || !stage.current) return
    const marks = milestones(samples, locale === "en" ? METERS_PER_MILE : 1000)
    setNear(
      stage.current.setRun(steps, seconds, others, [
        { text: t("start"), at: 0, end: true },
        { text: t("finish"), at: 1, end: true },
        ...marks.map((m) => ({ text: String(m.n), at: m.at })),
      ])
    )
    setStreets(null)
    void stage.current.setStreets(true)
  }, [steps, samples, seconds, others, locale, t])

  useEffect(() => stage.current?.setGhosts(ghosts), [ghosts])
  useEffect(() => stage.current?.light(lit), [lit])

  if (!webgl || !steps) {
    return (
      <div className="map nogl">
        <RouteThumb path={pathOf(samples)} size={260} />
        {!webgl && <p>{t("noWebgl")}</p>}
      </div>
    )
  }
  const count = steps.total.toLocaleString(locale === "es" ? "es-MX" : "en-US")
  return (
    <div className="map">
      <div className="stage" ref={host} />
      <button type="button" className="step-again" onClick={() => stage.current?.replay()}>
        {t("replay")}
      </button>
      <div className="step-key">
        {steps.real && (
          <span>
            <i />
            {t("steps", { count })}, {t("stride", { meters: (meters / steps.total).toFixed(2) })}
          </span>
        )}
        {near > 0 && (
          <button type="button" role="switch" aria-checked={ghosts} onClick={() => setGhosts(!ghosts)}>
            <i className="knob" />
            {t("week")}
          </button>
        )}
      </div>
      {streets === false && <p className="map-note">{t("noStreets")}</p>}
      {streets && (
        <p className="attr">
          <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>{" "}
          <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a>{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>
        </p>
      )}
    </div>
  )
}
