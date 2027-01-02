/** A route as a small drawing, north up. */
export function RouteThumb({ path, size }: { path: [number, number][] | null; size: number }) {
  let d = ""
  if (path && path.length > 1) {
    const pad = 3
    const k = Math.cos((path[0][0] * Math.PI) / 180)
    const xs = path.map(([, lon]) => lon * k)
    const ys = path.map(([lat]) => -lat)
    const x0 = Math.min(...xs), y0 = Math.min(...ys)
    const w = Math.max(...xs) - x0, h = Math.max(...ys) - y0
    const room = size - pad * 2
    const s = room / Math.max(w, h, 1e-5)
    const at = (v: number, from: number, span: number) => (pad + (v - from) * s + (room - span * s) / 2).toFixed(1)
    d = xs.map((x, i) => `${i ? "L" : "M"}${at(x, x0, w)} ${at(ys[i], y0, h)}`).join("")
  }
  return (
    <svg className="thumb" viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
      {d && <path d={d} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />}
    </svg>
  )
}
