// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/lib/flow.ts).
// What the video tells about a run, and when. No drawing here.
import { cadenceOf } from '@/lib/shares/route';
import { climbOf, maxHeartRateOf, splitsOf } from '@/lib/shares/detail';
import type { SharesFormat } from '@/lib/shares/format';
import type { VideoRun } from '@/lib/shares/video';
import { wrapLon } from '../map/geo';

/** Seconds: the whole route starts to wind back, the run leaves, it arrives, and the end, which is also the start. */
export const DIVE = 1.1, GO = 3.1, END = 13.6, T = 17, FPS = 30;
/** Points along the route, evenly spaced in time. */
export const N = 1000;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a: number, b: number, t: number) => a + (b - a) * t, part = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const smooth = (x: number) => x * x * (3 - 2 * x), soft = (x: number) => x * x * x * (x * (x * 6 - 15) + 10), ease = (x: number) => 1 - (1 - x) ** 3;
/** How much of the route has been run at each moment of the video, and the other way around. */
export const headAt = (t: number) => { const x = part(t, GO, END); return mix(x, soft(x), 0.3); };
export const whenDone = (p: number) => { let a = GO, b = END; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (headAt(m) < p) a = m; else b = m; } return b; };
/** How much of the route is drawn: all of it, winding back, then as it is run. */
export const drawnAt = (t: number) => (t < DIVE ? 1 : t < GO ? 1 - smooth(part(t, DIVE, GO - 0.55)) : headAt(t));
/** The value of a list at a part (0 to 1) of its length. */
export const pick = (v: ArrayLike<number>, p: number) => { const q = clamp(p) * (v.length - 1), i = Math.min(v.length - 2, Math.floor(q)); return mix(v[i], v[i + 1], q - i); };
/** The same sound every time: a sequence of numbers that only looks random. */
export function dice(seed: number) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A whole mile or kilometer. */
export interface Mark { n: number; sec: number; /** Where it starts and ends, as parts of what is drawn. */ from: number; p: number; /** When the run gets there. */ t: number; /** On the map. Long runs only mark some. */ shown: boolean }
type Live = 'pace' | 'hr' | 'cad' | 'stride' | 'climb';
export interface Flow {
  lat: number[]; lon: number[]; /** Metres run. */ dist: number[]; /** 0 slowest, 1 fastest. */ heat: number[];
  /** The part of the run's time that is drawn: 0 to 1 unless the ends are hidden. */ from: number; to: number;
  /** Metres in a mile or a kilometer, and how many of them were run. */ per: number; units: number; marks: Mark[]; best: Mark | null; live: Partial<Record<Live, number[]>>;
}
/** Metres hidden around each end. */
const HIDE = 300;
const known = (v: (number | null)[] | undefined): v is (number | null)[] => !!v?.some((x) => x != null);
/** As the watch says it, or from the altitude when it only sent that. */
const climbed = (run: VideoRun) => run.climb ?? climbOf(run.samples);

/** `ends` false leaves out what is close to the start and the finish. Null when there is no route. */
export function flowOf(run: VideoRun, per: number, ends: boolean): Flow | null {
  const d = run.samples;
  const idx = d.t.flatMap((_, i) => (d.lat?.[i] != null && d.lon?.[i] != null ? [i] : [])); if (idx.length < 2 || !(d.t[idx.at(-1)!] > d.t[idx[0]])) return null;
  const near = (v: (number | null)[], i: number, w: number) => { let s = 0, n = 0; for (let j = Math.max(0, i - w); j <= Math.min(v.length - 1, i + w); j++) if (v[j] != null) { s += v[j]!; n++; } return n ? s / n : NaN; };
  const lon0 = d.lon![idx[0]]!, la = idx.map((i) => d.lat![i]!), lo = idx.map((i) => lon0 + wrapLon(d.lon![i]! - lon0)), k = Math.cos((la[0] * Math.PI) / 180), M = 111320, gap = (i: number, j: number) => Math.hypot((lo[i] - lo[j]) * M * k, (la[i] - la[j]) * M);
  const t0 = d.t[idx[0]], span = d.t[idx.at(-1)!] - t0, at = idx.map((i) => (d.t[i] - t0) / span);
  // Distance as the watch counted it, or along the points when it did not.
  let far = 0; const seen = idx.map((i) => (far = Math.max(far, d.dist[i] ?? 0))); if (!far) idx.forEach((_, i) => { if (i) far += gap(i, i - 1); seen[i] = far; }); const run1 = seen.map((v) => (v / (far || 1)) * run.meters);
  let a = 0, b = 1;
  if (!ends) { const n = idx.length - 1, most = run.meters * 0.15, i = seen.findIndex((_, j) => gap(j, 0) > HIDE || run1[j] > most); let j = n; while (j > 0 && gap(j, n) <= HIDE && run.meters - run1[j] <= most) j--; if (i > 0 && j > i) { a = at[i]; b = at[j]; } }
  const slices = Array.from({ length: N }, () => ({ j: 1, f: 0 })); { let j = 1; slices.forEach((s, i) => { const v = mix(a, b, i / (N - 1)); while (j < at.length - 1 && at[j] < v) j++; s.j = j; s.f = clamp((v - at[j - 1]) / (at[j] - at[j - 1] || 1)); }); }
  const even = (v: number[]) => slices.map(({ j, f }) => mix(v[j - 1], v[j], f)), lat = even(la.map((_, i) => near(la, i, 1))), lon = even(lo.map((_, i) => near(lo, i, 1))), dist = even(run1);
  const sec = run.seconds * (b - a), w = Math.max(3, Math.round((N * 22) / sec)), spd = dist.map((_, i) => { const p = Math.max(0, i - w), q = Math.min(N - 1, i + w); return (dist[q] - dist[p]) / (((q - p) / (N - 1)) * sec); });
  const order = [...spd].sort((x, y) => x - y), slow = order[Math.floor(N * 0.07)], fast = order[Math.floor(N * 0.95)], heat = spd.map((v) => (fast - slow > 0.02 ? part(v, slow, fast) : 0.5)); for (let i = 1; i < N; i++) heat[i] = mix(heat[i - 1], heat[i], 0.3);
  const live: Flow['live'] = { pace: spd };
  for (const c of ['hr', 'cad'] as const) { const ch = d.ch[c]; if (known(ch)) { const v = idx.map((i) => ch[i]); let last = near(v, 0, v.length); live[c] = slices.map(({ j }) => { const x = near(v, j, 6); return Number.isNaN(x) ? last : (last = x); }); } }
  if (live.cad) live.stride = live.cad.map((cad, i) => (spd[i] * 60) / (cad || 1));
  // Climb adds up as it goes, and ends in what the watch says.
  const up = climbed(run), alt = d.ch.alt;
  if (known(alt) && up) { const v = idx.map((i) => alt[i]); let sum = 0, last = NaN; const sums = v.map((_, i) => { const x = near(v, i, 8); if (x > last) sum += x - last; if (!Number.isNaN(x)) last = x; return sum; }); if (sum > 0) live.climb = even(sums.map((x) => (x / sum) * up)); }
  const units = run.meters / per, whole = splitsOf(d, per).filter((m) => m.dist > per - 5).slice(0, Math.floor(units + 0.01)), each = [1, 2, 5, 10, 20].find((n) => whole.length / n <= 9) ?? 50;
  const reach = (n: number) => { const m = n * per, i = dist.findIndex((v) => v >= m); return i < 1 ? (i ? 1 : 0) : (i - 1 + (m - dist[i - 1]) / (dist[i] - dist[i - 1] || 1)) / (N - 1); };
  const marks = whole.map((m, i): Mark => { const p = reach(i + 1); return { n: i + 1, sec: m.sec, from: reach(i), p, t: whenDone(p), shown: (i + 1) % each === 0 && p > 0 && p < 1 }; });
  return { lat, lon, dist, heat, from: a, to: b, per, units, marks, best: marks.length > 1 ? marks.reduce((x, y) => (y.sec < x.sec ? y : x)) : null, live };
}

/** The numbers a runner can put in the video: what every provider sends. Each run offers those its watch measured. */
export const FIGS = ['time', 'pace', 'hr', 'hrMax', 'cad', 'steps', 'stride', 'climb'] as const;
export type FigId = (typeof FIGS)[number];
/** There is room for these. */
export const MOST = 3;
export interface Figure { id: FigId; /** Its name in the list to choose from. */ name: string; label: string; unit: string; value: string; /** While it is being run. */ now: { label: string; at: (p: number) => string } }
export interface FigureWords { name: (id: FigId) => string; average: (name: string) => string; bpm: string; spm: string }

export function figuresOf(run: VideoRun, flow: Flow, f: SharesFormat, words: FigureWords): Figure[] {
  const { live, from, to } = flow, { seconds, meters } = run, out: Figure[] = [], round = (v: number) => f.number(v, 0);
  /** `line`: how it changes along the run. `avg`: its total is an average. */
  const add = (id: FigId, unit: string, total: number | null, say: (v: number) => string, line?: number[], avg = false) => {
    if (!total) return;
    const name = words.name(id), label = avg ? words.average(name) : name, value = say(total);
    out.push({ id, name, unit, label, value, now: line ? { label: name, at: (p) => say(pick(line, p)) } : { label, at: () => value } });
  };
  const cadence = cadenceOf(run.samples), steps = cadence && (cadence * seconds) / 60;
  add('time', '', seconds, f.clock, [from * seconds, to * seconds]);
  add('pace', `/${f.unit}`, seconds && meters / seconds, f.paceOf, live.pace, true);
  add('hr', words.bpm, run.heartRate, round, live.hr, true);
  add('hrMax', words.bpm, maxHeartRateOf(run.samples), round);
  add('cad', words.spm, cadence, round, live.cad, true);
  add('steps', '', steps, round, steps ? [from * steps, to * steps] : undefined);
  add('stride', 'm', steps && meters / steps, (v) => f.number(v, 2), live.stride, true);
  add('climb', f.heightUnit, climbed(run), f.height, live.climb);
  return out;
}
