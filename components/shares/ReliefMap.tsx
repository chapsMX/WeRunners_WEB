"use client"

import { useLocale, useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import { sharesFormat } from "@/lib/shares/format"
import { pathOf } from "@/lib/shares/route"
import type { RunSamples } from "@/lib/shares/samples"
import { Attribution } from "./Attribution"
import { ReliefStage, type Rgb } from "./map/relief"
import { hasWebGL } from "./map/stage"
import type { Playhead } from "./playhead"
import { RouteThumb } from "./RouteThumb"

type Props = {
  samples: RunSamples
  /** One color per sample. */
  colors: Rgb[] | null
  playhead: Playhead
  /** A new object moves the camera: behind the runner, or back to the whole route. */
  view: { follow: boolean }
}

/** The run in relief over its streets and buildings, colored by one of its measurements. */
export function ReliefMap({ samples, colors, playhead, view }: Props) {
  const t = useTranslations("shares.map")
  const locale = useLocale()
  const host = useRef<HTMLDivElement>(null)
  const stage = useRef<ReliefStage | null>(null)
  const seen = useRef(view)
  const [webgl] = useState(hasWebGL)
  const [streets, setStreets] = useState<boolean | null>(null)

  useEffect(() => {
    if (!webgl || !host.current) return
    // The panels over the map: color on top, replay at the bottom.
    const small = host.current.clientWidth < 600
    const s = new ReliefStage(host.current, small ? { top: 96, right: 18, bottom: 124, left: 18 } : { top: 40, right: 30, bottom: 90, left: 30 })
    s.onStreets = setStreets
    stage.current = s
    return () => {
      s.dispose()
      stage.current = null
    }
  }, [webgl])

  useEffect(() => {
    stage.current?.setRun(samples, colors, { start: t("start"), finish: t("finish"), unit: sharesFormat(locale).per })
    if (playhead.t != null) stage.current?.setTime(playhead.t, playhead.playing)
  }, [samples, colors, playhead, locale, t])

  useEffect(() => {
    setStreets(null)
    void stage.current?.setStreets()
  }, [samples])

  useEffect(() => playhead.subscribe(() => stage.current?.setTime(playhead.t, playhead.playing)), [playhead])

  useEffect(() => {
    if (seen.current === view) return
    seen.current = view
    stage.current?.follow(view.follow)
  }, [view])

  if (!webgl) {
    return (
      <div className="map nogl">
        <RouteThumb path={pathOf(samples)} size={260} />
        <p>{t("noWebgl")}</p>
      </div>
    )
  }
  return (
    <div className="map">
      <div className="stage" ref={host} />
      {streets === false && <p className="map-note">{t("noStreets")}</p>}
      {streets && <Attribution />}
    </div>
  )
}
