"use client"

// Ported from Running Dashboard (We Runners, Apache-2.0), src/ui/charts.tsx.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react"
import { indexAt, quantile } from "@/lib/shares/detail"
import type { Playhead } from "./playhead"

const LEFT = 58, RIGHT = 12, TOP = 10, HEIGHT = 120

/** Round values between two ends, about `n` of them, never closer than 1. */
function ticks(lo: number, hi: number, n: number): number[] {
  const raw = (hi - lo || 1) / n
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, [1, 2, 5, 10].map((k) => k * power).find((s) => s >= raw) ?? 1)
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(v)
  // A single line gives no scale.
  return out.length < 2 && step > 1 ? ticks(lo, hi, n * 2) : out
}

/** Speeds whose pace is a round clock value. `per` is the meters in a mile or kilometer. */
function paceTicks(lo: number, hi: number, n: number, per: number): number[] {
  const from = per / Math.max(hi, 0.1), to = per / Math.max(lo, 0.1)
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => (to - from) / s <= n) ?? 1200
  const out: number[] = []
  for (let v = Math.ceil(from / step) * step; v <= to; v += step) if (v) out.push(per / v)
  return out
}

type Props = {
  label: string
  time: number[]
  dist: (number | null)[]
  values: (number | null)[]
  /** The reading under the pointer. */
  read: (v: number) => string
  /** The same value next to its grid line. */
  tick: (v: number) => string
  /** Meters at the right edge, and in one mile or kilometer. */
  total: number
  per: number
  playhead: Playhead
  pace?: boolean
  fill?: boolean
  /** Writes the distances under the last chart. */
  axis?: boolean
}

/** One measurement along the run. Pointing at it moves the shared playhead. */
export function Strip({ label, time, dist, values, read, tick, total, per, playhead, pace, fill, axis }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const cursor = useRef<SVGGElement>(null)
  const reading = useRef<HTMLSpanElement>(null)
  const [width, setWidth] = useState(0)
  const bottom = axis ? 24 : 8
  const height = HEIGHT + (axis ? 16 : 0)

  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const observer = new ResizeObserver(() => setWidth(el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const graph = useMemo(() => {
    const known = values.filter((v): v is number => v != null)
    // The odd extreme reading must not flatten the rest.
    let lo = quantile(known, 0.02), hi = quantile(known, 0.98)
    const pad = (hi - lo || 1) * 0.1
    lo -= pad
    hi += pad
    const x = (m: number) => LEFT + (m / total) * (width - LEFT - RIGHT)
    const y = (v: number) => TOP + (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (height - TOP - bottom)
    let path = "", pen = false, first = 0, last = 0
    values.forEach((v, i) => {
      const m = dist[i]
      if (v == null || m == null) {
        pen = false
        return
      }
      if (!path) first = x(m)
      last = x(m)
      path += `${pen ? "L" : "M"}${x(m).toFixed(1)} ${y(v).toFixed(1)}`
      pen = true
    })
    const inner = [lo + pad * 0.5, hi - pad * 0.5] as const
    return { x, y, path, first, last, ticks: pace ? paceTicks(...inner, 4, per) : ticks(...inner, 3) }
  }, [values, dist, total, width, height, bottom, pace, per])

  useEffect(() => {
    const draw = () => {
      const g = cursor.current, out = reading.current
      if (!g || !out) return
      const i = playhead.t == null ? null : indexAt(time, playhead.t)
      const m = i == null ? null : dist[i], v = i == null ? null : values[i]
      g.style.display = m == null || v == null ? "none" : ""
      out.textContent = m == null || v == null ? "" : read(v)
      if (m != null && v != null) {
        g.setAttribute("transform", `translate(${graph.x(m)} 0)`)
        g.querySelector("circle")?.setAttribute("cy", String(graph.y(v)))
      }
    }
    draw()
    return playhead.subscribe(draw)
  }, [playhead, graph, time, dist, values, read])

  const point = (e: PointerEvent<SVGSVGElement>) => {
    const m = ((e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT) / (width - LEFT - RIGHT)) * total
    let best = 0
    for (let i = 0; i < dist.length; i++) if ((dist[i] ?? Infinity) <= m) best = i
    playhead.hover(time[best])
  }
  const leave = () => playhead.hover(null)
  const marks = axis ? ticks(0, total / per, width < 500 ? 6 : 10).filter((v) => v > 0) : []

  return (
    <div className="strip" ref={host}>
      <p>
        {label} <span ref={reading} />
      </p>
      <div style={{ height }}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={label} onPointerDown={point} onPointerMove={point} onPointerLeave={leave} onPointerCancel={leave}>
            {graph.ticks.map((v) => (
              <g key={v}>
                <line className="grid-line" x1={LEFT} x2={width - RIGHT} y1={graph.y(v)} y2={graph.y(v)} />
                <text x={LEFT - 8} y={graph.y(v) + 4} textAnchor="end">{tick(v)}</text>
              </g>
            ))}
            {marks.map((n) => (
              <text key={n} x={graph.x(n * per)} y={height - 4} textAnchor="middle">{n}</text>
            ))}
            {fill && graph.path && <path className="area" d={`${graph.path}L${graph.last} ${height - bottom}L${graph.first} ${height - bottom}Z`} />}
            <path className="curve" d={graph.path} />
            <g ref={cursor} style={{ display: "none" }}>
              <line className="cursor" y1={TOP} y2={height - bottom} />
              <circle r={4.5} />
            </g>
          </svg>
        )}
      </div>
    </div>
  )
}
