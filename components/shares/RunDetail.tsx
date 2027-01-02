"use client"

import dynamic from "next/dynamic"
import { useLocale, useTranslations } from "next-intl"
import { useMemo, useState, type ReactNode } from "react"
import { CHANNELS, channelOf, effortsOf, heatOf, indexAt, RAMP, splitsOf, type Channel } from "@/lib/shares/detail"
import { sharesFormat, type SharesFormat } from "@/lib/shares/format"
import type { RunSamples } from "@/lib/shares/samples"
import { Figure } from "./Figure"
import { usePlayhead, usePlaying, useTime, type Playhead } from "./playhead"
import { Strip } from "./Strip"

// The map brings three.js with it: only the browser loads it, after the page.
const ReliefMap = dynamic(() => import("./ReliefMap").then((m) => m.ReliefMap), { ssr: false, loading: () => <div className="map" /> })

type Props = {
  samples: RunSamples
  seconds: number
  meters: number
  /** Shown under the charts. */
  children: ReactNode
}

/** The run on its map, its charts and its splits, all looking at the same moment. */
export function RunDetail({ samples, seconds, meters, children }: Props) {
  const t = useTranslations("shares.detail")
  const names = useTranslations("shares")
  const locale = useLocale()
  const format = useMemo(() => sharesFormat(locale), [locale])
  const playhead = usePlayhead(samples.t[samples.t.length - 1])
  const [picked, setPicked] = useState<Channel>("spd")
  const [view, setView] = useState({ follow: false })

  const channels = useMemo(() => {
    const show: Record<Channel, { label: string; read: (v: number) => string; tick: (v: number) => string }> = {
      spd: { label: names("pace"), read: (v) => `${format.paceOf(v)} /${format.unit}`, tick: format.paceOf },
      hr: { label: names("heartRate"), read: (v) => `${format.number(v, 0)} ${names("bpm")}`, tick: (v) => format.number(v, 0) },
      // Already in feet or meters, so its grid lines are round in both.
      alt: { label: t("elevation"), read: (v) => `${format.number(v, 0)} ${format.heightUnit}`, tick: (v) => `${format.number(v, 0)} ${format.heightUnit}` },
      cad: { label: t("cadence"), read: (v) => `${format.number(v, 0)} ${t("spm")}`, tick: (v) => format.number(v, 0) },
    }
    return CHANNELS.flatMap((id) => {
      const values = channelOf(samples, id)
      if (!values) return []
      return [{ id, ...show[id], values: id === "alt" ? values.map((v) => (v == null ? null : format.toHeight(v))) : values }]
    })
  }, [samples, format, names, t])

  const channel = channels.find((c) => c.id === picked) ?? channels[0]
  const heat = useMemo(() => (channel ? heatOf(channel.values) : null), [channel])
  const total = useMemo(() => samples.dist.reduce<number>((max, d) => Math.max(max, d ?? 0), 0), [samples])

  return (
    <>
      {samples.lat ? (
        <div className="relief">
          <ReliefMap samples={samples} colors={heat?.rgb ?? null} playhead={playhead} view={view} />
          {channel && heat && (
            <div className="color-by">
              <label>
                {t("colorBy")}{" "}
                <select value={channel.id} onChange={(e) => setPicked(e.target.value as Channel)}>
                  {channels.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </label>
              <p>
                {channel.read(heat.lo)}
                <i style={{ background: `linear-gradient(90deg, ${RAMP.join(",")})` }} />
                {channel.read(heat.hi)}
              </p>
            </div>
          )}
          <Transport
            playhead={playhead}
            clock={(now) => format.clock(now ?? seconds)}
            distance={(now) => `${format.distance((now == null ? null : samples.dist[indexAt(samples.t, now)]) ?? meters)} ${format.unit}`}
            reading={(now) => {
              const value = channel?.values[indexAt(samples.t, now)]
              return value == null ? null : channel.read(value)
            }}
            follow={view.follow}
            setFollow={(follow) => setView({ follow })}
          />
        </div>
      ) : (
        <p className="soft no-route">{t("noRoute")}</p>
      )}

      {total > 0 ? (
        <div className="run-cols">
          <div>
            {channels.length > 0 && (
              <section>
                <h2>{t("along")}</h2>
                {channels.map((c, i) => (
                  <Strip
                    key={c.id}
                    label={c.label}
                    time={samples.t}
                    dist={samples.dist}
                    values={c.values}
                    read={c.read}
                    tick={c.tick}
                    total={total}
                    per={format.per}
                    playhead={playhead}
                    pace={c.id === "spd"}
                    fill={c.id === "alt"}
                    axis={i === channels.length - 1}
                  />
                ))}
              </section>
            )}
            {children}
          </div>
          <div>
            <Splits samples={samples} format={format} playhead={playhead} />
            <Bests samples={samples} format={format} />
          </div>
        </div>
      ) : (
        children
      )}
    </>
  )
}

type TransportProps = {
  playhead: Playhead
  clock: (now: number | null) => string
  distance: (now: number | null) => string
  reading: (now: number) => string | null
  follow: boolean
  setFollow: (on: boolean) => void
}

function Transport({ playhead, clock, distance, reading, follow, setFollow }: TransportProps) {
  const t = useTranslations("shares.detail")
  const names = useTranslations("shares")
  const now = useTime(playhead)
  const playing = usePlaying(playhead)
  return (
    <div className="transport">
      <button type="button" className="play" onClick={() => playhead.toggle()}>
        {t(playing ? "pause" : "replay")}
      </button>
      <input
        type="range"
        min={0}
        max={playhead.max}
        step={1}
        value={now ?? 0}
        aria-label={names("time")}
        aria-valuetext={clock(now ?? 0)}
        onChange={(e) => {
          playhead.stop()
          playhead.set(Number(e.target.value))
        }}
      />
      <p>
        <b>{clock(now)}</b> <span>{distance(now)}</span> {now != null && <span>{reading(now)}</span>}
      </p>
      <div className="seg" role="group" aria-label={t("view")}>
        <button type="button" aria-pressed={!follow} onClick={() => setFollow(false)}>
          {t("overview")}
        </button>
        <button
          type="button"
          aria-pressed={follow}
          onClick={() => {
            if (playhead.t == null) playhead.set(0)
            setFollow(true)
          }}
        >
          {t("follow")}
        </button>
      </div>
    </div>
  )
}

function Splits({ samples, format, playhead }: { samples: RunSamples; format: SharesFormat; playhead: Playhead }) {
  const t = useTranslations("shares.detail")
  const names = useTranslations("shares")
  const rows = useMemo(() => {
    let start = samples.t[0]
    return splitsOf(samples, format.per).map((split) => {
      const middle = start + split.sec / 2
      start += split.sec
      return { ...split, middle, speed: split.dist / Math.max(1, split.sec) }
    })
  }, [samples, format])
  if (!rows.length) return null

  // A last stretch of a few meters must not decide the scale.
  const fair = rows.filter((r) => r.dist >= format.per * 0.5).map((r) => r.speed)
  const speeds = fair.length ? fair : rows.map((r) => r.speed)
  const top = Math.max(...speeds)
  const low = Math.min(...speeds) * 0.92
  const hasHr = rows.some((r) => r.hr != null)
  const hasUp = rows.some((r) => r.up != null)
  return (
    <section>
      <h2>{t("splits")}</h2>
      <table className="splits">
        <thead>
          <tr>
            <th scope="col">{format.unit}</th>
            <th scope="col">{names("pace")}</th>
            <th scope="col">{names("time")}</th>
            {hasHr && <th scope="col">{names("heartRate")}</th>}
            {hasUp && <th scope="col">{t("climb")}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} onPointerEnter={() => playhead.hover(row.middle)} onPointerLeave={() => playhead.hover(null)}>
              <td>{row.dist >= format.per * 0.98 ? i + 1 : format.distance(row.dist)}</td>
              <td>
                <i
                  style={{ width: `${Math.max(6, Math.min(1, (row.speed - low) / (top - low || 1)) * 100)}%` }}
                  data-best={row.speed === top || undefined}
                />
                <b>{format.paceOf(row.speed)}</b>
              </td>
              <td>{format.clock(row.sec)}</td>
              {hasHr && <td>{row.hr ?? "–"}</td>}
              {hasUp && <td>{row.up == null ? "–" : `${format.height(row.up)} ${format.heightUnit}`}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Bests({ samples, format }: { samples: RunSamples; format: SharesFormat }) {
  const t = useTranslations("shares.detail")
  const efforts = useMemo(() => effortsOf(samples), [samples])
  if (!efforts.length) return null
  const nameOf = (meters: number) => {
    if (meters === 1609) return t("mile")
    if (meters === 21_098) return t("half")
    if (meters === 42_195) return t("marathon")
    return meters < 1000 ? `${meters} m` : `${meters / 1000} km`
  }
  return (
    <section className="bests">
      <h2>{t("bests")}</h2>
      <dl className="figs">
        {efforts.map(({ meters, sec, from }) => (
          <Figure
            key={meters}
            label={nameOf(meters)}
            value={format.clock(sec)}
            note={`${format.distance(from, 1)}–${format.distance(from + meters, 1)} ${format.unit}`}
          />
        ))}
      </dl>
    </section>
  )
}
