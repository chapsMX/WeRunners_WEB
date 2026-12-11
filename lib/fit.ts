// Server-only: reads GPS positions from a FIT activity file (Suunto exports).
// Only `record` messages (global 20) are decoded, and only position_lat /
// position_long (fields 0 and 1, sint32 semicircles). Everything else is
// skipped by size. The file comes from outside, so every read is bounds-
// checked and a malformed file just ends the scan (we keep what we read).
// Spec: FIT protocol (header, definition / data messages, compressed timestamps).
import type { LatLon } from "@/lib/routes"

const RECORD = 20
const INVALID_SINT32 = 0x7fffffff
const SEMICIRCLE_TO_DEG = 180 / 2 ** 31
/** More than any run needs (a 24 h ultra at 1 s ≈ 86 k). */
const MAX_POINTS = 200_000

type Definition = { global: number; littleEndian: boolean; size: number; lat: number; lon: number }

export function parseFitPoints(bytes: Uint8Array): LatLon[] {
  const out: LatLon[] = []
  if (bytes.byteLength < 12) return out
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const headerSize = bytes[0]
  if (headerSize < 12 || headerSize > bytes.byteLength) return out
  if (String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) !== ".FIT") return out
  const end = Math.min(bytes.byteLength, headerSize + view.getUint32(4, true))

  const defs = new Map<number, Definition>()
  let i = headerSize
  while (i < end && out.length < MAX_POINTS) {
    const header = bytes[i++]
    if (header & 0x80) {
      // Compressed timestamp header: data message, local type in bits 5–6.
      const def = defs.get((header >> 5) & 0x03)
      if (!def || i + def.size > end) break
      read(def, i)
      i += def.size
      continue
    }
    const local = header & 0x0f
    if (header & 0x40) {
      // Definition message.
      if (i + 5 > end) break
      const littleEndian = bytes[i + 1] === 0
      const global = view.getUint16(i + 2, littleEndian)
      const fields = bytes[i + 4]
      i += 5
      if (i + fields * 3 > end) break
      let size = 0, lat = -1, lon = -1
      for (let f = 0; f < fields; f++) {
        const num = bytes[i], fsize = bytes[i + 1]
        if (fsize === 4 && num === 0) lat = size
        if (fsize === 4 && num === 1) lon = size
        size += fsize
        i += 3
      }
      if (header & 0x20) {
        // Developer fields: counted in the size, never read.
        if (i + 1 > end) break
        const devFields = bytes[i++]
        if (i + devFields * 3 > end) break
        for (let f = 0; f < devFields; f++) size += bytes[i + f * 3 + 1]
        i += devFields * 3
      }
      defs.set(local, { global, littleEndian, size, lat, lon })
      continue
    }
    const def = defs.get(local)
    if (!def || i + def.size > end) break
    read(def, i)
    i += def.size
  }
  return out

  function read(def: Definition, at: number) {
    if (def.global !== RECORD || def.lat < 0 || def.lon < 0) return
    const lat = view.getInt32(at + def.lat, def.littleEndian)
    const lon = view.getInt32(at + def.lon, def.littleEndian)
    if (lat === INVALID_SINT32 || lon === INVALID_SINT32) return
    out.push({ lat: lat * SEMICIRCLE_TO_DEG, lon: lon * SEMICIRCLE_TO_DEG })
  }
}
