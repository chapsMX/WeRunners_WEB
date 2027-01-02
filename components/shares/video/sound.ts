// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/lib/sound.ts).
// Sound effects for the shared video, made from nothing and timed with it. What rings past the end is heard at the start, so it loops like the picture.
import { clamp, dice, DIVE, END, GO, mix, T } from './flow';

export const RATE = 48000;
export interface Score { /** 0 slow, 1 fast, along the run. */ heat: number[]; /** Each mile that is marked, and when. */ marks: { t: number; best: boolean }[] }
/** Left and right. Takes a second or two. */
export function sound({ heat, marks }: Score): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const SR = RATE, LEN = Math.round(T * SR), TAU = Math.PI * 2, two = (): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] => [new Float32Array(LEN), new Float32Array(LEN)], dry = two(), wet = two(), rnd = dice(7);
  const glide = (a: number, b: number, t: number) => a * (b / a) ** clamp(t), smooth = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const put = (i: number, l: number, r: number, send: number) => { i = ((i % LEN) + LEN) % LEN; dry[0][i] += l; dry[1][i] += r; wet[0][i] += l * send; wet[1][i] += r * send; };
  const place = (pan: number) => [Math.cos(((pan + 1) * Math.PI) / 4), Math.sin(((pan + 1) * Math.PI) / 4)];

  /** Moving air. The filter opens towards the peak and closes after it. */
  function whoosh(t0: number, peak: number, t1: number, { f = [200, 2400, 300], gain = 0.5, pan = [0, 0], q = 0.9, send = 0.3, rise = 2.2, fall = 1.8 }) {
    const n = Math.round((t1 - t0) * SR), up = (peak - t0) / (t1 - t0), s = [[0, 0], [0, 0]];
    for (let i = 0; i < n; i++) {
      const x = i / n, e = x < up ? (x / up) ** rise : (1 - (x - up) / (1 - up)) ** fall, hz = x < up ? glide(f[0], f[1], x / up) : glide(f[1], f[2], (x - up) / (1 - up)), g = Math.tan((Math.PI * Math.min(hz, 16000)) / SR), k = 1 / q, a1 = 1 / (1 + g * (g + k)), v: number[] = [], shared = rnd() * 2 - 1;
      for (let c = 0; c < 2; c++) { const st = s[c], v3 = shared * 0.6 + (rnd() * 2 - 1) * 0.6 - st[1], v1 = a1 * st[0] + g * a1 * v3, v2 = st[1] + g * v1; st[0] = 2 * v1 - st[0]; st[1] = 2 * v2 - st[1]; v.push((v1 * k + v2 * 0.25) * e * gain); }
      const [l, r] = place(mix(pan[0], pan[1], smooth(x))); put(Math.round(t0 * SR) + i, v[0] * l * 1.41, v[1] * r * 1.41, send);
    }
  }
  /** A low hit with a short crack on top. */
  function hit(t: number, { gain = 0.8, from = 130, to = 38, long = 0.5, crack = 0.35, send = 0.25 }) {
    const n = Math.round(long * 4 * SR); let ph = 0, lp = 0;
    for (let i = 0; i < n; i++) { const s = i / SR; ph += (TAU * (to + (from - to) * Math.exp(-s * 22))) / SR; const body = (Math.tanh(Math.sin(ph) * 1.7) + 0.55 * Math.sin(ph * 3) * Math.exp(-s * 9)) * Math.exp(-s / (long * 0.55)) * Math.min(1, i / 60), w = rnd() * 2 - 1; lp += 0.35 * (w - lp); const v = (body * 0.8 + lp * crack * Math.exp(-s * 38) * 1.6) * gain * (1 - i / n); put(Math.round(t * SR) + i, v, v, send * 0.6); }
  }
  /** A footstep: a dry click with a hint of wood, no clear note, so it sits under any song. */
  function tick(t: number, pan: number, gain: number, hz: number) {
    const [l, r] = place(clamp(pan, -0.8, 0.8)); let hp = 0;
    for (let i = 0; i < SR * 0.05; i++) { const s = i / SR, w = rnd() * 2 - 1; hp += 0.5 * (w - hp); const v = ((w - hp) * Math.exp(-s * 900) * 0.9 + Math.sin(TAU * hz * s) * Math.exp(-s * 130) * 0.7 + Math.sin(TAU * hz * 2.76 * s) * Math.exp(-s * 260) * 0.35) * gain; put(Math.round(t * SR) + i, v * l * 1.41, v * r * 1.41, 0.22); }
  }
  /** Something appears on screen. */
  function pop(t: number, { gain = 0.3, f = [380, 900], pan = 0, long = 0.09 }) { const [l, r] = place(pan); let ph = 0; const n = Math.round(long * SR); for (let i = 0; i < n; i++) { const x = i / n; ph += (TAU * glide(f[0], f[1], x * 1.6)) / SR; const v = Math.sin(ph) * Math.sin(Math.PI * x) ** 0.6 * (1 - x) * gain * 1.6; put(Math.round(t * SR) + i, v * l * 1.41, v * r * 1.41, 0.3); } }
  /** Light running along the lines: many tiny glints at unrelated pitches. */
  function glints(t0: number, t1: number, n: number, gain: number, lo = 2600, hi = 9000) { for (let j = 0; j < n; j++) { const u = (j + rnd() * 0.9) / n, t = mix(t0, t1, u), hz = glide(lo, hi, rnd()), [l, r] = place(mix(-0.7, 0.7, rnd())), g = gain * (0.35 + 0.65 * rnd()) * Math.sin(Math.PI * clamp(u, 0.04, 0.96)); for (let i = 0; i < SR * 0.22; i++) { const s = i / SR, v = Math.sin(TAU * hz * s) * Math.exp(-s * 24) * Math.min(1, i / 40) * g; put(Math.round(t * SR) + i, v * l, v * r, 0.7); } } }

  // Down from the sky, the route winding back under us
  glints(0.05, 1.1, 14, 0.04); whoosh(DIVE - 0.25, 2.1, GO + 0.15, { f: [180, 3800, 260], gain: 0.8, pan: [-0.5, 0.4], rise: 1.8, fall: 1.6, send: 0.35 });
  for (let i = 0; i < 46; i++) { const u = i / 46; tick(mix(DIVE + 0.1, GO - 0.4, u), mix(0.7, -0.6, u) * Math.sin(i), 0.1 * Math.sin(Math.PI * mix(0.12, 0.9, u)), glide(1900, 600, u)); }
  glints(DIVE, GO - 0.2, 60, 0.05, 1800, 8000); hit(GO, { gain: 0.85, from: 150, to: 40, long: 0.5, crack: 0.4, send: 0.4 }); pop(GO + 0.02, { gain: 0.26, f: [480, 1250], long: 0.13 });
  // The flight: air that opens when the pace goes up, steps underneath, the city popping up around
  { const n = heat.length, a0 = GO, a1 = END, s = [0, 0, 0, 0]; const N2 = Math.round((a1 - a0) * SR); for (let i = 0; i < N2; i++) { const u = i / N2, q = u * (n - 1.001), k = Math.floor(q), h = mix(heat[k], heat[k + 1], q - k), hz = glide(260, 1500, h), g = 1 - Math.exp((-TAU * hz) / SR), env = smooth(u * 14) * (1 - smooth((u - 0.94) / 0.06)) * mix(0.14, 0.3, h); for (let c = 0; c < 2; c++) { s[c] += g * (rnd() * 2 - 1 - s[c]); s[c + 2] += g * (s[c] - s[c + 2]); } put(Math.round(a0 * SR) + i, s[2] * env * 1.5, s[3] * env * 1.5, 0.15); } }
  for (let t = GO + 0.2, i = 0; t < END - 0.1; t += 0.2, i++) tick(t, i % 2 ? 0.25 : -0.25, i % 2 ? 0.11 : 0.14, i % 2 ? 330 : 290);
  for (let i = 0; i < 110; i++) tick(GO + 0.1 + ((i + rnd()) / 110) * (END - GO - 0.6), rnd() * 1.6 - 0.8, 0.045 * (0.5 + rnd()), glide(420, 1100, rnd()));
  marks.forEach((m, i) => { const u = i / marks.length, b = m.best; hit(m.t, { gain: 0.24, from: 120, to: 60, long: 0.12, crack: 0.12, send: 0.3 }); pop(m.t, { gain: b ? 0.38 : 0.27, f: [glide(430, 720, u), glide(960, 1650, u)], pan: i % 2 ? 0.3 : -0.3, long: b ? 0.16 : 0.1 }); glints(m.t, m.t + 0.7, b ? 30 : 16, 0.05); });
  // Up again, the whole route, and its figures
  whoosh(END - 1.9, END + 0.1, END + 1.1, { f: [200, 3400, 260], gain: 0.72, pan: [0.4, -0.3], rise: 2.2, fall: 1.8, send: 0.4 }); glints(END, END + 1.2, 46, 0.055); hit(END, { gain: 0.8, from: 135, to: 40, long: 0.6, crack: 0.35, send: 0.45 });
  for (let i = 0; i < 4; i++) pop(END + 0.32 + i * 0.1, { gain: 0.17, f: [420 + i * 60, 900 + i * 130], pan: i % 2 ? 0.4 : -0.4 }); for (let i = 0; i < 9; i++) tick(END + 0.98 + i * 0.05, (i / 8) * 1.2 - 0.6, 0.14, glide(700, 1500, i / 8)); pop(END + 1.4, { gain: 0.34, f: [560, 1500], long: 0.16 }); glints(END + 1.42, END + 2.3, 22, 0.05); glints(T - 1.2, T - 0.05, 10, 0.035);

  // A room around it. Run twice, so what rings past the end is heard at the start.
  const COMB = [1687, 1601, 2053, 2251, 1933, 2411], ALL = [347, 113, 37];
  for (let c = 0; c < 2; c++) {
    const lines = COMB.map((n) => ({ b: new Float32Array(n + c * 31), i: 0, lp: 0 })), pass = ALL.map((n) => ({ b: new Float32Array(n + c * 7), i: 0 }));
    for (let turn = 0; turn < 2; turn++) for (let i = 0; i < LEN; i++) {
      let s = 0; for (const d of lines) { const o = d.b[d.i]; d.lp += 0.45 * (o - d.lp); d.b[d.i] = wet[c][i] + d.lp * 0.8; d.i = (d.i + 1) % d.b.length; s += o; } s /= 6;
      for (const d of pass) { const o = d.b[d.i], v = s + o * 0.6; d.b[d.i] = v; d.i = (d.i + 1) % d.b.length; s = o - v * 0.6; }
      if (turn) dry[c][i] += s * 0.9;
    }
  }

  // Clear out what no phone can play, then bring it to -3 dB with soft peaks, leaving room for music.
  let top = 0; const out = two();
  for (let c = 0; c < 2; c++) { const a = Math.exp((-TAU * 28) / SR); let x1 = 0, y = 0; for (let turn = 0; turn < 2; turn++) for (let i = 0; i < LEN; i++) { const x = dry[c][i]; y = a * (y + x - x1); x1 = x; if (turn) { out[c][i] = Math.tanh(y * 1.15); top = Math.max(top, Math.abs(out[c][i])); } } }
  for (const v of out) for (let i = 0; i < LEN; i++) v[i] *= 0.708 / top;
  return out;
}
