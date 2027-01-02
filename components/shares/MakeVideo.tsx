"use client"

import dynamic from "next/dynamic"
import { useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import { trackEvent } from "@/lib/analytics"
import type { VideoRun } from "@/lib/shares/video"

// It brings three.js and the encoder with it: loaded when someone makes a video.
const VideoDialog = dynamic(() => import("./VideoDialog").then((m) => m.VideoDialog), { ssr: false })

export type Shape = "tall" | "wide"

type Props = {
  run: VideoRun
  /** The sample run, not one of their own. */
  sample: boolean
  /** Where to look for a club, for runners without one. */
  clubsHref: string | null
}

/** "Create video": pick the shape, then the dialog makes it. */
export function MakeVideo({ run, sample, clubsHref }: Props) {
  const t = useTranslations("shares.video")
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [shape, setShape] = useState<Shape | null>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      setOpen(false)
      button.current?.focus()
    }
    addEventListener("pointerdown", onPointer)
    addEventListener("keydown", onKey)
    return () => {
      removeEventListener("pointerdown", onPointer)
      removeEventListener("keydown", onKey)
    }
  }, [open])

  return (
    <div className="make-video" ref={box}>
      <button ref={button} type="button" className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t("create")}
      </button>
      {open && (
        <div className="shapes">
          {(["tall", "wide"] as const).map((s) => (
            <button
              key={s}
              type="button"
              data-shape={s}
              onClick={() => {
                setOpen(false)
                setShape(s)
                trackEvent.videoOpen({ shape: s, sample })
              }}
            >
              <i />
              <span>
                {t(s)}
                <small>{t(`${s}For`)}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      {shape && (
        <VideoDialog
          run={run}
          shape={shape}
          sample={sample}
          clubsHref={clubsHref}
          onClose={() => {
            setShape(null)
            button.current?.focus()
          }}
        />
      )}
    </div>
  )
}
