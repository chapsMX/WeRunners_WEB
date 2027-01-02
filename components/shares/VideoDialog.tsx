"use client"

import { useLocale, useTranslations } from "next-intl"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { trackEvent } from "@/lib/analytics"
import { sharesFormat } from "@/lib/shares/format"
import type { VideoRun } from "@/lib/shares/video"
import type { Shape } from "./MakeVideo"
import { calm } from "./map/stage"
import { film, NoEncoder } from "./video/film"
import { FIGS, figuresOf, flowOf, MOST, T, type FigId } from "./video/flow"
import { FRAME, paintWords, type Words } from "./video/overlay"
import { FlowStage } from "./video/scene"

const PICKS_KEY = "shares-video-figures"
const USUAL: FigId[] = ["time", "pace", "hr"]

/** The numbers chosen last time, in this browser. */
function loadPicks(): FigId[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PICKS_KEY) ?? "null")
    return Array.isArray(saved) ? FIGS.filter((id) => saved.includes(id)).slice(0, MOST) : USUAL
  } catch {
    return USUAL
  }
}

function savePicks(picks: FigId[]) {
  try {
    localStorage.setItem(PICKS_KEY, JSON.stringify(picks))
  } catch {
    // Storage blocked: next time starts with the usual ones.
  }
}

type Step =
  | { at: "look"; failed?: "unsupported" | "failed" }
  | { at: "making"; percent: number }
  | { at: "done"; url: string; file: File; silent: boolean }

type Props = { run: VideoRun; shape: Shape; sample: boolean; clubsHref: string | null; onClose: () => void }

/** The run as a video: it plays while its numbers are chosen, and is made in this browser. */
export function VideoDialog({ run, shape, sample, clubsHref, onClose }: Props) {
  const t = useTranslations("shares.video")
  const locale = useLocale()
  const wide = shape === "wide"
  const { w, h } = FRAME(wide)
  const about = useMemo(() => ({ shape, sample }), [shape, sample])

  const dialog = useRef<HTMLDialogElement>(null)
  const preview = useRef<HTMLCanvasElement>(null)
  const reel = useRef<HTMLCanvasElement>(null)
  const clock = useRef(0)
  const job = useRef<AbortController | null>(null)
  const madeUrl = useRef("")

  const [picks, setPicks] = useState(loadPicks)
  // Always starts hidden: showing where someone lives is never the default.
  const [ends, setEnds] = useState(false)
  const [art, setArt] = useState<{ logo: HTMLImageElement; font: string } | null>(null)
  const [stage, setStage] = useState<FlowStage | null>(null)
  const [broken, setBroken] = useState(false)
  const [step, setStep] = useState<Step>({ at: "look" })

  const format = useMemo(() => sharesFormat(locale), [locale])
  const flow = useMemo(() => flowOf(run, format.per, ends), [run, format, ends])
  const figures = useMemo(
    () =>
      flow
        ? figuresOf(run, flow, format, {
            name: (id) => t(`figures.${id}`),
            average: (name) => t("average", { name }),
            bpm: t("bpm"),
            spm: t("spm"),
          })
        : [],
    [run, flow, format, t]
  )
  const chosen = useMemo(() => figures.filter((f) => picks.includes(f.id)), [figures, picks])

  const words = useMemo<Words | null>(
    () =>
      stage && stage.flow === flow && art
        ? {
            wide,
            flow: stage.flow,
            stops: stage.stops(),
            place: run.title.toUpperCase(),
            day: run.day,
            clock: [run.startMinute, run.seconds / 60],
            figs: chosen,
            logo: art.logo,
            font: art.font,
            duration: format.clock,
            say: {
              unit: format.unit.toUpperCase(),
              split: t("split"),
              fastest: t("fastest"),
              note: t("hiddenNote"),
            },
          }
        : null,
    [stage, flow, art, wide, run, chosen, format, t]
  )

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  // The letters and the logo have to be here before they can be drawn.
  useEffect(() => {
    let on = true
    const font = getComputedStyle(dialog.current!).fontFamily
    const logo = new Image(490, 328)
    logo.src = "/images/logoWhite.svg"
    Promise.all([logo.decode(), ...[500, 620, 800].map((weight) => document.fonts.load(`${weight} 40px ${font}`, "áéMI"))]).then(
      () => on && setArt({ logo, font }),
      (e) => {
        console.warn(e)
        if (on) setBroken(true)
      }
    )
    return () => {
      on = false
    }
  }, [])

  useEffect(() => {
    if (!flow) return
    let on = true
    let made: FlowStage | null = null
    setStage(null)
    // The dialog opens first: building the city takes a moment.
    const id = setTimeout(async () => {
      try {
        made = new FlowStage(flow, wide)
        await made.city()
        if (on) setStage(made)
      } catch (e) {
        console.warn(e)
        if (on) setBroken(true)
      }
    }, 60)
    return () => {
      on = false
      clearTimeout(id)
      made?.dispose()
    }
  }, [flow, wide])

  const noPreview = broken || !flow
  useEffect(() => {
    if (noPreview) trackEvent.videoError(about, "preview")
  }, [noPreview, about])

  const looking = step.at === "look"
  useEffect(() => {
    if (!stage || !words || !looking) return
    const g = preview.current!.getContext("2d", { alpha: false })!
    const still = calm()
    let raf = 0
    let last = 0
    let n = 0
    const play = (now: number) => {
      if (last) clock.current = (clock.current + Math.min(0.1, (now - last) / 1000)) % T
      last = now
      paintWords(g, words, stage.draw(g, still ? 0 : clock.current, n++, still))
      if (!still) raf = requestAnimationFrame(play)
    }
    raf = requestAnimationFrame(play)
    return () => cancelAnimationFrame(raf)
  }, [stage, words, looking])

  const drop = useCallback(() => {
    job.current?.abort()
    if (madeUrl.current) URL.revokeObjectURL(madeUrl.current)
    madeUrl.current = ""
  }, [])
  useEffect(() => drop, [drop])

  async function make() {
    if (!stage || !words) return
    drop()
    const stop = (job.current = new AbortController())
    setStep({ at: "making", percent: 0 })
    trackEvent.videoGenerate(about, { figures: chosen.map((f) => f.id), endsHidden: !ends })
    const startedAt = performance.now()
    // A phone that locks its screen stops the video.
    const awake = await navigator.wakeLock?.request("screen").catch(() => null)
    try {
      const made = await film(stage, words, reel.current!, stop.signal, (part) => setStep({ at: "making", percent: Math.floor(part * 100) }))
      if (stop.signal.aborted) return
      // we-runners-2026-12-31-es-ver.mp4
      const name = `we-runners-${run.dateKey}-${locale}-${wide ? "hor" : "ver"}.mp4`
      const file = new File([made.file], name, { type: "video/mp4" })
      madeUrl.current = URL.createObjectURL(file)
      trackEvent.videoReady(about, { seconds: Math.round((performance.now() - startedAt) / 1000), silent: made.silent })
      setStep({ at: "done", url: madeUrl.current, file, silent: made.silent })
    } catch (e) {
      if (stop.signal.aborted) return
      console.warn(e)
      const failed = e instanceof NoEncoder ? "unsupported" : "failed"
      trackEvent.videoError(about, failed)
      setStep({ at: "look", failed })
    } finally {
      awake?.release().catch(() => {})
    }
  }

  function again() {
    drop()
    clock.current = 0
    setStep({ at: "look" })
  }

  function cancel() {
    trackEvent.videoCancel(about)
    again()
  }

  function close() {
    if (step.at === "making") trackEvent.videoCancel(about)
    onClose()
  }

  async function share(file: File) {
    try {
      await navigator.share({ files: [file] })
      trackEvent.videoShare(about)
    } catch {
      // They closed the share sheet.
    }
  }

  function toggle(id: FigId) {
    const next = FIGS.filter((x) => (x === id ? !picks.includes(id) : chosen.some((c) => c.id === x)))
    setPicks(next)
    savePicks(next)
  }

  const ready = !!stage && !!words
  const error = noPreview ? "failed" : step.at === "look" ? step.failed : undefined
  const canShare = step.at === "done" && !!navigator.canShare?.({ files: [step.file] })

  return (
    <dialog
      ref={dialog}
      className="how video"
      data-shape={shape}
      aria-labelledby="video-title"
      onClose={close}
      // Outside the panel closes it, but never throws away a video.
      onClick={(e) => e.target === e.currentTarget && looking && dialog.current?.close()}
    >
      <div className="how-panel">
        <header>
          <h2 id="video-title">{t("title")}</h2>
          <button type="button" aria-label={t("close")} onClick={() => dialog.current?.close()}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </header>

        <div className="how-body">
          <div className="video-view">
            <canvas ref={preview} width={w} height={h} hidden={!looking || !ready} role="img" aria-label={t("title")} />
            <canvas ref={reel} width={w} height={h} hidden={step.at !== "making"} />
            {looking && !ready && !error && (
              <p role="status" className="soft">
                {t("drawing")}
              </p>
            )}
            {step.at === "done" && <video src={step.url} controls autoPlay loop muted playsInline />}
          </div>

          <div className="video-side">
            {looking && (
              <fieldset>
                <legend>{t("show")}</legend>
                <p className="quiet">{t("most", { count: MOST })}</p>
                <div>
                  {figures.map(({ id, name }) => {
                    const on = picks.includes(id)
                    return (
                      <button key={id} type="button" role="switch" aria-checked={on} disabled={!on && chosen.length >= MOST} onClick={() => toggle(id)}>
                        <i />
                        {name}
                      </button>
                    )
                  })}
                </div>
                <button type="button" role="switch" className="apart" aria-checked={!ends} onClick={() => setEnds(!ends)}>
                  <i />
                  {t("hideEnds")}
                </button>
                <p className="quiet">{t(ends ? "endsShown" : "endsHidden")}</p>
              </fieldset>
            )}
            {step.at === "making" && (
              <div className="video-making">
                <p role="status">{t("making", { percent: step.percent })}</p>
                <progress max={100} value={step.percent} aria-label={t("generate")} />
                <p className="quiet">{t("keepOpen")}</p>
              </div>
            )}
            {step.at === "done" && (
              <>
                {step.silent && <p className="quiet">{t("silent")}</p>}
                <p className="soft">{t("local")}</p>
                {clubsHref && (
                  <aside>
                    <h3>{t("clubTitle")}</h3>
                    <p className="soft">{t("clubText")}</p>
                    <a href={clubsHref} target="_blank" rel="noopener" onClick={() => trackEvent.sharesClubClick()}>
                      {t("clubLink")} →
                    </a>
                  </aside>
                )}
              </>
            )}
            {error && (
              <p className="video-error" role="alert">
                {t(error)}
              </p>
            )}
            {looking && ready && !stage.mapped && <p className="quiet">{t("noStreets")}</p>}
          </div>
        </div>

        <footer>
          {looking && (
            <button type="button" className="btn" disabled={!ready} onClick={make}>
              {t("generate")}
            </button>
          )}
          {step.at === "making" && (
            <button type="button" className="btn plain" onClick={cancel}>
              {t("cancel")}
            </button>
          )}
          {step.at === "done" && (
            <>
              {canShare && (
                <button type="button" className="btn" onClick={() => share(step.file)}>
                  {t("share")}
                </button>
              )}
              <a className={canShare ? "btn plain" : "btn"} href={step.url} download={step.file.name} onClick={() => trackEvent.videoDownload(about)}>
                {t("download")}
              </a>
              <button type="button" className="btn plain" onClick={again}>
                {t("change")}
              </button>
            </>
          )}
        </footer>
      </div>
    </dialog>
  )
}
