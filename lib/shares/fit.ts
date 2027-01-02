// Reads every sample of a FIT activity file (Polar and Suunto exports): position,
// distance, altitude, heart rate, speed and cadence, with pauses taken out of the
// clock. lib/fit.ts stays the reader for route shapes (positions only).
// The file comes from outside: every read is bounds-checked and a malformed file
// just ends the scan (we keep what we read).
import { packSamples, position, type RunSamples, type Sample } from "./samples"

const RECORD = 20
const EVENT = 21
const SEMICIRCLE_TO_DEG = 180 / 2 ** 31
/** More than any run needs (a 24 h ultra at 1 s ≈ 86 k). */
const MAX_RECORDS = 200_000

// Field numbers of the public FIT profile.
const TIMESTAMP = 253
const FIELDS: Record<number, Record<number, string>> = {
  [RECORD]: { 0: "lat", 1: "lon", 2: "alt", 3: "hr", 4: "cad", 5: "dist", 6: "spd", 53: "cadFraction", 73: "enhancedSpd", 78: "enhancedAlt" },
  [EVENT]: { 0: "event", 1: "type" },
}

type Field = { num: number; size: number; base: number }
type Definition = { global: number; littleEndian: boolean; size: number; fields: Field[] }
type Message = Record<string, number | null>

/** One number; each FIT type reserves a value for "no data". */
function readNumber(view: DataView, at: number, { size, base }: Field, le: boolean): number | null {
  const type = base & 0x1f
  const unless = (v: number, invalid: number) => (v === invalid ? null : v)
  if (size === 1 && type === 1) return unless(view.getInt8(at), 0x7f)
  if (size === 1 && type !== 7) return unless(view.getUint8(at), 0xff)
  if (size === 2 && type === 3) return unless(view.getInt16(at, le), 0x7fff)
  if (size === 2 && (type === 4 || type === 11)) return unless(view.getUint16(at, le), 0xffff)
  if (size === 4 && type === 5) return unless(view.getInt32(at, le), 0x7fffffff)
  if (size === 4 && (type === 6 || type === 12)) return unless(view.getUint32(at, le), 0xffffffff)
  return null
}

function readMessages(bytes: Uint8Array): { records: Message[]; events: Message[] } {
  const records: Message[] = []
  const events: Message[] = []
  const out = { records, events }
  if (bytes.byteLength < 12) return out
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const headerSize = bytes[0]
  if (headerSize < 12 || headerSize > bytes.byteLength) return out
  if (String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) !== ".FIT") return out
  const end = Math.min(bytes.byteLength, headerSize + view.getUint32(4, true))

  const defs = new Map<number, Definition>()
  let clock = 0
  let i = headerSize
  while (i < end && records.length < MAX_RECORDS) {
    const header = bytes[i++]
    const compressed = (header & 0x80) !== 0
    if (!compressed && header & 0x40) {
      // Definition message.
      if (i + 5 > end) break
      const littleEndian = bytes[i + 1] === 0
      const global = view.getUint16(i + 2, littleEndian)
      const count = bytes[i + 4]
      i += 5
      if (i + count * 3 > end) break
      const fields: Field[] = []
      let size = 0
      for (let f = 0; f < count; f++, i += 3) {
        fields.push({ num: bytes[i], size: bytes[i + 1], base: bytes[i + 2] })
        size += bytes[i + 1]
      }
      if (header & 0x20) {
        // Developer fields: counted in the size, never read.
        if (i + 1 > end) break
        const devFields = bytes[i++]
        if (i + devFields * 3 > end) break
        for (let f = 0; f < devFields; f++, i += 3) size += bytes[i + 1]
      }
      defs.set(header & 0x0f, { global, littleEndian, size, fields })
      continue
    }

    const def = defs.get(compressed ? (header >> 5) & 0x03 : header & 0x0f)
    if (!def || i + def.size > end) break
    // Compressed header: seconds since the last full timestamp, in 5 bits.
    if (compressed) clock += ((header & 0x1f) - (clock & 0x1f)) & 0x1f
    const names = FIELDS[def.global]
    const message: Message = {}
    let at = i
    for (const field of def.fields) {
      if (field.num === TIMESTAMP) clock = readNumber(view, at, field, def.littleEndian) ?? clock
      const name = names?.[field.num]
      if (name) message[name] = readNumber(view, at, field, def.littleEndian)
      at += field.size
    }
    i += def.size
    if (names) (def.global === RECORD ? records : events).push({ ...message, time: clock })
  }
  return out
}

/** Stretches when the timer was stopped (event 0: type 0 starts it; 1 and 4 stop it). */
function pausesOf(events: Message[]): [number, number][] {
  const pauses: [number, number][] = []
  let stoppedAt: number | null = null
  for (const e of events) {
    if (e.event !== 0 || !e.time) continue
    if (e.type === 0) {
      if (stoppedAt != null) pauses.push([stoppedAt, e.time])
      stoppedAt = null
    } else if ((e.type === 1 || e.type === 4) && stoppedAt == null) {
      stoppedAt = e.time
    }
  }
  return pauses
}

const scaled = (v: number | null | undefined, k: number) => (v == null ? null : v * k)

export function readFitSamples(bytes: Uint8Array): RunSamples | null {
  const { records, events } = readMessages(bytes)
  const timed = records.filter((r) => r.time)
  if (timed.length < 2) return null
  const start = timed[0].time!
  const pauses = pausesOf(events)
  const timer = (time: number) =>
    pauses.reduce((t, [from, to]) => t - Math.max(0, Math.min(time, to) - Math.max(from, start)), time - start)

  return packSamples(
    timed.map((r): Sample => {
      const alt = r.enhancedAlt ?? r.alt
      return {
        t: timer(r.time!),
        ...position(scaled(r.lat, SEMICIRCLE_TO_DEG), scaled(r.lon, SEMICIRCLE_TO_DEG)),
        dist: scaled(r.dist, 0.01),
        alt: alt == null ? null : alt / 5 - 500,
        hr: r.hr || null,
        spd: scaled(r.enhancedSpd ?? r.spd, 0.001),
        // Stored for one leg.
        cad: r.cad == null ? null : (r.cad + (r.cadFraction ?? 0) / 128) * 2,
      }
    })
  )
}
