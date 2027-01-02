// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/lib/overlay.ts).
// The words and numbers over the video, in the runner's language and units.
import { DIVE, drawnAt, ease, END, GO, headAt, mix, part, pick, smooth } from './flow';
import type { Figure, Flow, Mark } from './flow';

const INK = '#ffffff', SOFT = '#b9cdf3', GREEN = '#63f807', NAVY = '#00215a', DARK = '#06230a';
/** The licence of the streets asks for this on every copy. */
const CREDIT = 'OpenFreeMap © OpenMapTiles © OpenStreetMap';
/** Size in pixels, the lens, how far the scene sits to the right of the middle, and where the whole route has to fit. */
export const FRAME = (wide: boolean) => (wide ? { w: 1920, h: 1080, focal: 2400, shift: 240, box: [780, 130, 1820, 870] } : { w: 1080, h: 1920, focal: 3240.6, shift: 0, box: [120, 380, 960, 1085] });
interface Area { x0: number; x1: number; y0: number; y1: number }
/** Where the labels that point at the route can go. */
export const AREA = (wide: boolean): Area => (wide ? { x0: 780, x1: 1880, y0: 110, y1: 930 } : { x0: 40, x1: 1040, y0: 440, y1: 1180 });
/** What was drawn under the words. */
export interface Sight { t: number; /** 0 over the whole route, 1 next to the runner. */ near: number; /** Where a part of the route falls on the picture. */ spot: (p: number, y?: number) => [number, number]; names: { text: string; at: [number, number] }[]; area: Area; mapped: boolean }
export interface Words { wide: boolean; flow: Flow; /** The splits marked on the map. */ stops: Mark[]; place: string; day: string; /** Minutes after midnight, and how many went by until the end. */ clock: [from: number, long: number]; figs: Figure[]; logo: HTMLImageElement; font: string; say: Say; duration: (sec: number) => string }
/** What the video says, already translated. `note`: the ends of the route are left out. */
export interface Say { unit: string; split: string; fastest: string; note: string }

type G = CanvasRenderingContext2D;
interface Type { px: number; w?: number; st?: CanvasFontStretch; sp?: number; ink?: string; a?: number; align?: CanvasTextAlign; glow?: number }
const LAYOUT = {
  tall: { x: 70, wide: 940, place: [262, 104, 860], day: [326, 42], note: [370, 28], miles: [1372, 300, 926], bar: 1416, split: [48, 29], figs: [1572, 74, 42, 30], we: [1716, 50], credit: [540, 1770, 19] },
  flat: { x: 84, wide: 640, place: [158, 84, 640], day: [212, 34], note: [250, 23], miles: [808, 230, 640], bar: 848, split: [40, 23], figs: [980, 54, 34, 25], we: [968, 42], credit: [1836, 1018, 17] },
} as const;
const hour = (m: number) => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(Math.floor(m) % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
/** Where each number goes: the first at the left, the last at the right, and the same space on both sides of the one between. */
export function slots(sizes: number[], x: number, wide: number): [x: number, align: CanvasTextAlign][] {
  const [a, , c] = sizes, end = x + wide; return ([[x, 'left'], ...(sizes.length > 2 ? [[(x + a + end - c) / 2, 'center']] : []), [end, 'right']] as [number, CanvasTextAlign][]).slice(0, sizes.length);
}

export function paintWords(g: G, o: Words, { t, near, spot, names, area, mapped }: Sight) {
  const L = o.wide ? LAYOUT.flat : LAYOUT.tall, { x: X, wide: WIDE } = L, W = o.wide ? 1920 : 1080, { flow, duration } = o, { units, marks, best } = flow, NOTE = o.say.note, UNIT = o.say.unit;
  const type = ({ px, w = 800, st = 'expanded', sp = 0 }: Type) => { g.font = `${w} ${st} ${px}px ${o.font}`; g.fontStretch = st; g.letterSpacing = `${sp}px`; }, long = (s: string, f: Type) => { type(f); return g.measureText(s).width; };
  const say = (s: string, x: number, y: number, f: Type) => { const { ink = INK, a = 1, align = 'left', glow = 0 } = f; type(f); const m = g.measureText(s).width; if (a <= 0) return m; g.textAlign = align; g.globalAlpha = a; g.fillStyle = ink; g.shadowColor = glow ? 'rgba(0,18,56,.95)' : 'transparent'; g.shadowBlur = glow; g.fillText(s, x, y); g.globalAlpha = 1; g.shadowBlur = 0; return m; };
  const dot = (x: number, y: number, w: number, h: number, ink: string) => { g.fillStyle = ink; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); };
  const note: Type = { px: L.note[1], w: 600, st: 'normal', ink: SOFT, glow: 18 }, noted = flow.from > 0 || flow.to < 1 ? X + long(NOTE, note) + 20 : 0;
  /** Where the map can start having words, lower under the note. `half` is half the width of what goes there. */
  const top = (x: number, half: number) => area.y0 + (noted && !o.wide ? 65 * (1 - smooth(part(x - half, noted, noted + 60))) : 0);
  /** Words on the map fade before they reach the others. */
  const free = (x: number, y: number, half = 20) => {
    // The wide map fills the picture, with words in three of its corners.
    if (o.wide) return [[0, 0, 744, noted ? 262 : 226], [0, 630, 744, 1080], [1270, 900, 1920, 1080]].reduce((a, [x0, y0, x1, y1]) => a * smooth(part(Math.hypot(Math.max(0, x0 - x - half, x - half - x1), Math.max(0, y0 - y - 14, y - 14 - y1)), 6, 60)), smooth(part(y, 24, 80)) * (1 - smooth(part(y, 1000, 1056))));
    return smooth(part(y, top(x, half) - 100, top(x, half) - 20)) * (1 - smooth(part(y, area.y1 - 70, area.y1 + 10)));
  };
  const flag = (s: string, x: number, y: number, a: number, grow: number, bg: string, ink: string, px: number, under = false) => {
    const w = long(s, { px }) + px * 1.2; if (a <= 0 || x < area.x0 || x > area.x1 || y < (under ? area.y0 : top(x, w / 2)) || y > area.y1) return;
    const h = px * 1.7, cx = Math.min(W - 24 - w / 2, Math.max((o.wide ? area.x0 - 40 : 24) + w / 2, x)), ty = under ? -h - 11 : -13;
    g.save(); g.translate(x, under ? y + 26 : y - 26); g.scale(grow, grow); g.translate(cx - x, under ? h + 12 : 0); g.globalAlpha = a; dot(-w / 2, -h - 12, w, h, bg); g.beginPath(); g.moveTo(x - cx - 11, ty); g.lineTo(x - cx + 11, ty); g.lineTo(x - cx, under ? ty - 15 : 2); g.fill(); say(s, 0, -12 - h * 0.29, { px, align: 'center', ink, a }); g.restore();
  };
  g.setTransform(1, 0, 0, 1, 0, 0); g.textBaseline = 'alphabetic';
  const p = drawnAt(t), early = t < 8, whole = early ? 1 - smooth(part(t, DIVE, DIVE + 0.35)) : smooth(part(t, END + 0.25, END + 0.7)), live = early ? smooth(part(t, GO - 0.35, GO)) : 1 - smooth(part(t, END - 0.05, END + 0.2)), gone = p >= 1 ? units : pick(flow.dist, p) / flow.per;

  for (const { text, at: [x, y] } of names) { const f: Type = { px: mix(19, 27, near), w: 650, st: 'semi-expanded', sp: 2.5, ink: '#cfe0ff', align: 'center', glow: 12 }; say(text, x, y, { ...f, a: 0.62 * free(x, y, long(text, f) / 2) * near }); }
  for (const m of o.stops) {
    const age = t < GO ? 9 : t - m.t; if (age < 0 || (early && p < m.p)) continue; const [x, y] = spot(m.p), a = free(x, y), r = 19 * (0.6 + 0.4 * ease(part(age, 0, 0.22)));
    g.globalAlpha = a; g.fillStyle = NAVY; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.lineWidth = 3; g.strokeStyle = GREEN; g.stroke(); say(String(m.n), x, y + 8, { px: 22, st: 'normal', align: 'center', a });
    if (t > GO && t < END) flag(`${o.say.split} ${m.n}  ${duration(m.sec)}`, x, y, part(age, 0, 0.1) * (1 - part(age, 0.95, 1.15)), 0.5 + 0.5 * ease(part(age, 0, 0.25)), GREEN, DARK, 38);
  }
  if (best && best.from < 1 && best.p > 0) { const [x, y] = spot(mix(best.from, best.p, 0.6)); flag(`${o.say.fastest}  ${duration(best.sec)}`, x, y - 14, early ? 1 - part(t, DIVE - 0.25, DIVE) : part(t, END + 0.95, END + 1.1), early ? 1 : 0.5 + 0.5 * ease(part(t, END + 0.95, END + 1.25)), INK, NAVY, 32, !o.wide || y < 790); }

  // Where and when.
  { const [y, most, room] = L.place; say(o.place, X - 3, y, { px: Math.min(most, (100 * room) / long(o.place, { px: 100 })), glow: 26 }); } say(`${o.day}  ·  ${hour(o.clock[0] + o.clock[1] * mix(flow.from, flow.to, p))}`, X, L.day[0], { px: L.day[1], w: 700, st: 'semi-expanded', ink: GREEN, glow: 18 });
  if (noted) say(NOTE, X, L.note[0], note);
  // How far.
  { const [y, most, room] = L.miles, px = Math.min(most, (100 * room) / (long(units.toFixed(2), { px: 100, sp: -2.4 }) + long(UNIT, { px: 100 }) * 0.34)), w = say(gone.toFixed(2), X - 10, y, { px, sp: -px * 0.024, glow: 34 }); say(UNIT, X + w + 6, y, { px: px * 0.34, ink: GREEN, glow: 20 }); }
  // Split by split. When there are many, only those on the map have their time written.
  { const n = Math.ceil(units - 0.005), one = WIDE / units, gap = Math.min(7, one * 0.25), [down, px] = L.split;
    for (let i = 0; i < n; i++) {
      const x = X + i * one, end = Math.min(units, i + 1), w = Math.max(2, (end - i) * one - gap), k = part(gone, i, end), m = marks[i]; dot(x, L.bar, w, 11, 'rgba(120,160,235,.28)'); if (k > 0) dot(x, L.bar, Math.max(Math.min(11, w), w * k), 11, m && m === best && whole > 0.5 ? INK : GREEN);
      if (m && (one > px * 2.9 || m.shown)) { const on = t < GO ? +(gone >= m.n) : part(t, m.t, m.t + 0.25), bold = m === best; say(duration(m.sec), x, L.bar + down + (1 - ease(on)) * 10, { px, w: bold ? 800 : 620, st: 'normal', ink: bold ? INK : SOFT, a: on }); }
    } }
  // The watch. It counts four times a second, in places that do not move.
  { const [y, px, unit, name] = L.figs, big: Type = { px, st: 'semi-expanded', sp: -1 }, small: Type = { px: unit, w: 700, st: 'normal' }, tag: Type = { px: name, w: 600, st: 'normal', ink: GREEN }, room = (c: Figure) => (c.unit ? long(c.unit, small) + px * 0.12 : 0);
    const sizes = o.figs.map((c) => Math.max(long(c.value.replace(/\d/g, '0'), big) + room(c), long(c.label, tag), long(c.now.label, tag))), k = Math.min(1, WIDE / (sizes.reduce((s, v) => s + v, 0) + 40 * (sizes.length - 1) || 1)), at = slots(sizes.map((v) => v * k), X, WIDE), now = headAt(Math.max(GO, Math.floor(t * 4) / 4));
    const put = (running: boolean, a: number, dy: number) => { if (a > 0) o.figs.forEach((c, i) => {
      const [x, align] = at[i], value = running ? c.now.at(c.id === 'time' ? p : now) : c.value, u = room(c) * k, all = long(value, { ...big, px: px * k }) + u, from = align === 'left' ? x : align === 'right' ? x - all : x - all / 2;
      say(value, from, y + dy, { ...big, px: px * k, a }); if (c.unit) say(c.unit, from + all - u + px * 0.12 * k, y + dy, { ...small, px: unit * k, ink: SOFT, a }); say(running ? c.now.label : c.label, x, y + dy + px * 0.57, { ...tag, px: name * k, a, align });
    }); };
    put(false, whole, (1 - whole) * (early ? -14 : 14)); put(true, live, (1 - live) * (early ? 14 : -14)); }
  // Who makes it possible.
  { const [y, px] = L.we, gap = px * 0.42, h = px * 1.75, w = (h * 980) / 656, by: Type = { px: px * 0.86, w: 500, st: 'normal', ink: SOFT }, we: Type = { px, w: 520, st: 'semi-expanded' }, run: Type = { px, st: 'semi-expanded' }, a = long('Powered by', by), b = long('We ', we); const all = a + gap * 2.3 + w + b + long('Runners', run); let x = o.wide ? W - X - all : (W - all) / 2; say('Powered by', x, y, by); x += a + gap * 1.3; g.drawImage(o.logo, x, y - px * 0.36 - h / 2, w, h); x += w + gap; say('We ', x, y, we); say('Runners', x + b, y, run); }
  if (mapped) say(CREDIT, L.credit[0], L.credit[1], { px: L.credit[2], w: 500, st: 'normal', ink: '#86a3da', align: o.wide ? 'right' : 'center' });
}
