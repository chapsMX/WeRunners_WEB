// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/three/route.ts), for a single run.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { RunSamples } from '@/lib/shares/samples';
import { EARTH, Geo } from './geo';
import { calm, disposeTree, Stage } from './stage';
import type { Inset, Label } from './stage';
import { buildings, loadPatch, places, sheet } from './streets';

export type Rgb = [number, number, number];
interface Track { samples: RunSamples; t: number[]; pts: THREE.Vector3[]; line: Line2; head: THREE.Group; group: THREE.Group }
interface Flight { from: THREE.Vector3; to: THREE.Vector3; tf: THREE.Vector3; tt: THREE.Vector3; k: number }
const SIZE = 100, GREEN = '#63f807', DARK = '#04102b', isPlace = (l: Label) => l.el.classList.contains('place');

/** One run over the streets where it happened. Height is the run's own elevation, exaggerated. */
export class ReliefStage extends Stage {
  private track: Track | null = null; private geo = new Geo(0, 0, 1); private ground = new THREE.Group(); private abort = new AbortController();
  private half = 0; private grown = 1; private moved = false; private fly: Flight | null = null; private following = false;
  onStreets: (ok: boolean) => void = () => {};

  constructor(host: HTMLElement, inset: Inset) {
    super(host);
    this.inset = inset;
    this.scene.add(this.ground);
    this.controls.maxDistance = 420; this.controls.minDistance = 4;
    this.controls.addEventListener('start', () => { this.moved = true; this.fly = null; });
  }

  /** `colors` has one colour per sample (0-255). A new colour on the same run keeps the camera where it is. */
  setRun(samples: RunSamples, colors: Rgb[] | null, names: { start: string; finish: string; unit: number }) {
    const same = this.track?.samples === samples;
    if (this.track) { this.scene.remove(this.track.group); disposeTree(this.track.group); this.track = null; }
    this.dropLabels((l) => !isPlace(l));
    const { lat, lon, dist } = samples, idx = samples.t.flatMap((_, i) => (lat?.[i] != null && lon?.[i] != null ? [i] : []));
    if (!lat || !lon || idx.length < 2) return;
    const range = (v: number[]) => { let a = Infinity, b = -Infinity; for (const x of v) { a = Math.min(a, x); b = Math.max(b, x); } return [a, b]; };
    const [a0, a1] = range(idx.map((i) => lat[i]!)), [o0, o1] = range(idx.map((i) => lon[i]!)), mid = (a0 + a1) / 2, k = EARTH / 360;
    const span = Math.max(250, (a1 - a0) * k, (o1 - o0) * k * Math.cos((mid * Math.PI) / 180));
    const geo = (this.geo = new Geo(mid, (o0 + o1) / 2, SIZE / span)); this.half = span / 2;
    const alt = samples.ch.alt, known = (alt ?? []).filter((v): v is number => v != null), [low, high] = known.length ? range(known) : [0, 0];
    // Hills are stretched until readable, never past a tenth of the route's width.
    const lift = high > low ? Math.min(8 * geo.s, (SIZE * 0.1) / (high - low)) : 0;
    const pts = idx.map((i) => { const [x, z] = geo.xz(lat[i]!, lon[i]!); return new THREE.Vector3(x, 0.55 + ((alt?.[i] ?? low) - low) * lift, z); });
    this.track = this.draw3d(samples, idx, pts, colors);

    const first = pts[0], end = pts[pts.length - 1];
    if (first.distanceTo(end) < 6) this.label(`${names.start} · ${names.finish}`, first, 'pin'); else { this.label(names.start, first, 'pin'); this.label(names.finish, end, 'pin'); }
    const total = dist[idx[idx.length - 1]] ?? 0, step = [1, 2, 5, 10].find((s) => total / names.unit / s <= 11) ?? 10;
    // On laps the marks of later rounds land on the first ones: keep the first, and stay clear of start and finish.
    const marks = [first, end];
    for (let m = step; m * names.unit < total - names.unit * 0.3; m += step) { const j = idx.findIndex((i) => dist[i] != null && dist[i]! >= m * names.unit); if (j > 0 && !marks.some((p) => p.distanceTo(pts[j]) < 3.5)) { marks.push(pts[j]); this.label(`${m}`, pts[j], 'mark'); } }
    if (same) { this.grown = 1; this.wake(); return; }
    this.moved = false; this.following = false;
    this.grown = calm() ? 1 : 0;
    this.frameRoute(true);
  }

  private draw3d(samples: RunSamples, idx: number[], pts: THREE.Vector3[], colors: Rgb[] | null): Track {
    const flat = new THREE.Color(GREEN), c = new THREE.Color(), rgb: number[] = [];
    for (const i of idx) { const v = colors?.[i]; if (v) c.setRGB(v[0] / 255, v[1] / 255, v[2] / 255, THREE.SRGBColorSpace); else c.copy(flat); rgb.push(c.r, c.g, c.b); }
    const geom = new LineGeometry();
    geom.setPositions(pts.flatMap((p) => [p.x, p.y, p.z])); geom.setColors(rgb);
    const mat = (o: object) => new LineMaterial({ vertexColors: true, linewidth: 5.5, worldUnits: false, transparent: true, ...o });
    const line = new Line2(geom, mat({})), ghost = new Line2(geom, mat({ opacity: 0.38, depthTest: false, depthWrite: false }));
    // A dark edge keeps the route readable over bright streets. It leaves no depth behind, or its round joints would bite into the line.
    const edge = new Line2(geom, new LineMaterial({ color: DARK, linewidth: 9, transparent: true, depthWrite: false }));
    edge.renderOrder = 3; line.renderOrder = 5; ghost.renderOrder = 4; line.frustumCulled = ghost.frustumCulled = edge.frustumCulled = false;
    const wp: number[] = [], wc: number[] = [], wi: number[] = [];
    pts.forEach((p, i) => { wp.push(p.x, p.y, p.z, p.x, 0.02, p.z); const [r, g, b] = rgb.slice(i * 3, i * 3 + 3); wc.push(r, g, b, 0.42, r, g, b, 0.04); if (i) { const q = i * 2; wi.push(q - 2, q - 1, q, q - 1, q + 1, q); } });
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 4)); wg.setIndex(wi);
    const wall = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    wall.renderOrder = 2;
    const head = arrow(), group = new THREE.Group();
    head.visible = false;
    group.add(wall, edge, ghost, line, head);
    this.scene.add(group);
    return { samples, t: idx.map((i) => samples.t[i]), pts, line, head, group };
  }

  async setStreets() {
    this.abort.abort(); this.abort = new AbortController();
    const { signal } = this.abort, { geo, half } = this;
    disposeTree(this.ground); this.ground.clear();
    this.dropLabels(isPlace);
    const grid = new THREE.PolarGridHelper(SIZE * 1.3, 16, 10, 96, '#1d4183', '#16356e');
    this.ground.add(grid); this.wake();
    if (!half) return;
    try {
      await document.fonts.ready;
      const near = half * 1.75, far = half * 4.6, font = getComputedStyle(this.host).fontFamily, small = this.host.clientWidth < 600;
      const [a, b] = await Promise.all([loadPatch(geo, near, signal, 4), loadPatch(geo, far, signal)]);
      const look = { tint: '#ffffff', labels: true, font, text: small ? 2 : 1.35 };
      const base = await sheet(this.renderer, geo, b, { px: 2048, y: -0.06, order: 0, hole: near / far, feather: 0.6, ...look }, signal);
      const top = base && (await sheet(this.renderer, geo, a, { px: this.touch ? 2048 : 4096, y: -0.03, order: 1, hole: 0, feather: 0.16, ...look }, signal));
      if (!base || !top || signal.aborted) { for (const m of [base, top]) if (m) disposeTree(m); return; }
      const city = buildings(geo, a, half * 1.7);
      this.ground.remove(grid); disposeTree(grid);
      for (const m of [base, top]) { (m.material as THREE.MeshBasicMaterial).opacity = 1; this.ground.add(m); }
      if (city) this.ground.add(city);
      // On a phone the same names take more of the map: fewer of them.
      const apart = Math.max(1, 900 / this.host.clientWidth), taken: { x: number; z: number }[] = [];
      for (const p of places(geo, a, near)) { if (taken.some((o) => Math.abs(o.x - p.x) < 16 * apart && Math.abs(o.z - p.z) < 5 * apart)) continue; taken.push(p); this.label(p.text, new THREE.Vector3(p.x, 1.2, p.z), 'place'); }
      this.onStreets(true); this.wake();
    } catch (e) { if (!signal.aborted) { console.warn(e); this.onStreets(false); } }
  }

  protected override onResize() { super.onResize(); if (!this.moved && this.track) this.frameRoute(true); }
  frameRoute(instant = false) {
    if (!this.track) return;
    const pts = this.track.pts.filter((_, i) => i % 6 === 0), { position: to, target } = this.fitCentered(pts, new THREE.Vector3(0.28, 1.05, 1));
    this.following = false;
    if (instant || calm()) { this.camera.position.copy(to); this.controls.target.copy(target); this.fly = null; } else this.fly = { from: this.camera.position.clone(), to, tf: this.controls.target.clone(), tt: target, k: 0 };
    this.moved = false; this.wake();
  }

  /** Puts the runner where they were at timer second `t`. Null clears the replay. */
  setTime(t: number | null, playing = false) {
    const tr = this.track;
    if (!tr) return;
    if (t != null) this.grown = 1;
    tr.head.visible = t != null;
    const all = tr.pts.length - 1;
    if (t == null) { if (this.grown === 1) tr.line.geometry.instanceCount = all; this.wake(); return; }
    let lo = 0, hi = tr.t.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr.t[m] <= t) lo = m; else hi = m; }
    const k = Math.max(0, Math.min(1, (t - tr.t[lo]) / Math.max(1, tr.t[hi] - tr.t[lo])));
    tr.head.position.lerpVectors(tr.pts[lo], tr.pts[hi], k);
    const a = tr.pts[Math.max(0, lo - 3)], b = tr.pts[Math.min(all, hi + 3)];
    tr.head.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    tr.line.geometry.instanceCount = playing || this.following ? Math.max(1, lo) : all;
    this.wake();
  }

  follow(on: boolean) {
    this.following = on;
    if (!on) return this.frameRoute();
    const h = this.track?.head;
    if (!h) return;
    const back = new THREE.Vector3(-1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), h.rotation.y), dist = Math.min(26, Math.max(9, 650 * this.geo.s));
    this.moved = true;
    this.fly = { from: this.camera.position.clone(), to: h.position.clone().addScaledVector(back, dist).add(new THREE.Vector3(0, dist * 0.8, 0)), tf: this.controls.target.clone(), tt: h.position.clone(), k: 0 };
    this.wake();
  }

  protected override frame(dt: number) {
    const tr = this.track;
    let more = false;
    if (this.fly) {
      const f = this.fly;
      f.k = Math.min(1, f.k + dt / 0.9);
      const e = 1 - (1 - f.k) ** 3;
      this.camera.position.lerpVectors(f.from, f.to, e); this.controls.target.lerpVectors(f.tf, f.tt, e);
      if (f.k >= 1) this.fly = null;
      more = true;
    } else if (this.following && tr) {
      const step = tr.head.position.clone().sub(this.controls.target).multiplyScalar(0.14);
      if (step.lengthSq() > 1e-6) { this.controls.target.add(step); this.camera.position.add(step); more = true; }
    }
    if (this.grown < 1 && tr) {
      this.grown = Math.min(1, this.grown + dt / 1.5);
      tr.line.geometry.instanceCount = Math.max(1, Math.round((tr.pts.length - 1) * (1 - (1 - this.grown) ** 3)));
      more = true;
    }
    if (tr?.head.visible) tr.head.scale.setScalar(this.camera.position.distanceTo(tr.head.position) * 0.012);
    return more;
  }
  override dispose() { this.abort.abort(); super.dispose(); }
}

/** The chevron from the We Runners mark, laid flat and pointing where the runner is going. */
function arrow() {
  const s = new THREE.Shape([[-1.1, -1.15], [-0.25, -1.15], [1.05, 0], [-0.25, 1.15], [-1.1, 1.15], [0.05, 0]].map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.Group();
  const make = (c: string, k: number, y: number, order: number) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, side: THREE.DoubleSide })); m.scale.setScalar(k); m.position.y = y; m.renderOrder = order; return m; };
  g.add(make(DARK, 1.45, 0, 8), make('#ffffff', 1.05, 0.02, 9));
  return g;
}
