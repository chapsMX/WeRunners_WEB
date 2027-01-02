// Ported from Running Dashboard (We Runners, Apache-2.0), src/lib/playhead.ts.
import { useEffect, useState, useSyncExternalStore } from "react"

/** Any run replays in this time. */
const REPLAY_MS = 45_000

/** The moment being looked at, in timer seconds. Shared by the map, the charts and the splits. */
export class Playhead {
  t: number | null = null
  playing = false
  private subs = new Set<() => void>()
  private raf = 0
  private last = 0

  constructor(readonly max: number) {}

  subscribe = (fn: () => void) => {
    this.subs.add(fn)
    return () => {
      this.subs.delete(fn)
    }
  }
  private emit() {
    this.subs.forEach((fn) => fn())
  }
  set(t: number | null) {
    this.t = t == null ? null : Math.max(0, Math.min(this.max, t))
    this.emit()
  }
  /** Pointing at a chart moves the marker, but never interrupts a replay. */
  hover(t: number | null) {
    if (!this.playing) this.set(t)
  }
  toggle() {
    if (this.playing) this.stop()
    else this.play()
  }
  private play() {
    if (this.t == null || this.t >= this.max - 1) this.t = 0
    this.playing = true
    this.last = 0
    const step = (now: number) => {
      if (!this.playing) return
      if (this.last) this.t = Math.min(this.max, (this.t ?? 0) + ((now - this.last) / REPLAY_MS) * this.max)
      this.last = now
      if ((this.t ?? 0) >= this.max) this.playing = false
      else this.raf = requestAnimationFrame(step)
      this.emit()
    }
    this.raf = requestAnimationFrame(step)
    this.emit()
  }
  stop() {
    this.playing = false
    cancelAnimationFrame(this.raf)
    this.emit()
  }
}

export function usePlayhead(max: number): Playhead {
  const [playhead] = useState(() => new Playhead(max))
  useEffect(() => () => playhead.stop(), [playhead])
  return playhead
}
export const useTime = (p: Playhead) => useSyncExternalStore(p.subscribe, () => p.t, () => null)
export const usePlaying = (p: Playhead) => useSyncExternalStore(p.subscribe, () => p.playing, () => false)
