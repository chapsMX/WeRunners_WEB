// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/three/steps.ts).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { MapRun, Steps } from '@/lib/shares/route';
import { EARTH, Geo, wrapLon as wrap } from './geo';
import { calm, disposeTree, Stage } from './stage';
import type { Inset, Label } from './stage';
import { loadPatch, places, sheet } from './streets';

/** The We Runners blue is #002e70. This is the same hue with enough light to be seen on a dark map. Both in linear light, for the glow. */
const BLUE = 'vec3(.01, .16, 1.)', PALE = 'vec3(.5, .74, .43)';
/** Seconds: the first step lands, the last one starts to land, the runner leaves, how long the run and the rest take. */
const LAND = 2.3, SPREAD = 1.9, GO = 5.2, RUN = 13, REST = 3.5, HALF = 20, /** How far the map turns while the steps spin. */ TURN = Math.PI * 1.35;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { smoothstep } = THREE.MathUtils;

const STEP = `
attribute vec3 orbit; attribute vec4 plan; attribute vec3 foot; // foot: sideways direction, and the part of the run
uniform float clock, px, size, radius, dpr; uniform vec3 centre;
varying vec3 ink; varying float strength, solid;
const float TAU = 6.2831853;
float turned(float t, float r) { return (1. + 1.1 / (.4 + r)) * (t < 1.8 ? t * t / 3.6 : t - .9); }
void main() {
  float land = plan.x, trip = plan.y, seed = plan.z, r = orbit.x, at = foot.z;
  float gather = 1. - pow(1. - clamp(clock / 1.4, 0., 1.), 3.), flatten = smoothstep(.4, 2.2, clock), go = clamp((clock - land + trip) / trip, 0., 1.), s = go * go * (3. - 2. * go);
  vec3 home = position + vec3(foot.x, 0., foot.y);
  float reach = radius * r * mix(2.4, 1., gather) * mix(.8, 1.2, flatten);
  float high = centre.y + orbit.z * radius * mix(2., 1., gather) * mix(1., .25, flatten) + sin(clock * 1.7 + seed * TAU) * .4;
  float angle = orbit.y + turned(clock, r) + plan.w * (1. - flatten);
  vec2 away = home.xz - centre.xz; float to = atan(away.y, away.x), last = orbit.y + turned(land, r); to += TAU * ceil((last - to) / TAU);
  float a = mix(angle, to, s), d = mix(reach, length(away), s), y = mix(high, home.y, s * s) + sin(go * 3.1416) * (1. + seed * 3.);
  float flash = exp(-abs(clock - land) * 8.), gone = 1. - smoothstep(.1, .8, clock - land);
  vec3 p = vec3(centre.x + cos(a) * d, y, centre.z + sin(a) * d);
  vec3 cloud = mix(vec3(.78, .95, 1.), mix(vec3(.18, .72, .92), vec3(.3, .42, 1.), smoothstep(.35, 1., r)), smoothstep(.0, .3, r));
  ink = mix(mix(pow(cloud, vec3(2.2)), ${PALE}, smoothstep(.2, .9, go)), vec3(1.), flash * .4);
  solid = smoothstep(.7, 1., go); strength = mix(.4, .8, solid) * smoothstep(0., .7, clock - seed * .5) * gone;
  vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = gone > 0. ? projectionMatrix * mv : vec4(2., 2., 2., 1.);
  gl_PointSize = clamp(px * size * mix(1.5, 1., solid) * (.6 + .8 * fract(seed * 7.3)) / -mv.z, 1.5 * dpr, mix(12., 7., solid) * dpr);
}`;
// Light in the air, ink on the ground: thousands of steps on one spot keep their colour instead of burning to white.
const STEP_INK = 'varying vec3 ink; varying float strength, solid; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float a = strength * mix((1. - d) * (1. - d * .4), 1. - smoothstep(.45, 1., d), solid); gl_FragColor = vec4(ink * a, a * solid); }';
const LINE = `attribute vec3 a, b; attribute vec4 info; uniform vec2 res; uniform float wide, pick; varying float side, at, sec, chosen;
void main() {
  vec4 A = projectionMatrix * modelViewMatrix * vec4(a, 1.), B = projectionMatrix * modelViewMatrix * vec4(b, 1.);
  side = position.x; at = mix(info.x, info.y, position.y); sec = info.z; chosen = pick < 0. ? 0. : info.w == pick ? 1. : -1.;
  vec2 d = (B.xy / B.w - A.xy / A.w) * res; d = length(d) > 1e-4 ? normalize(d) : vec2(1., 0.);
  vec4 P = position.y < .5 ? A : B; P.xy += vec2(-d.y, d.x) * side * wide / res * P.w; gl_Position = A.w < .02 || B.w < .02 ? vec4(2., 2., 2., 1.) : P;
}`;
/** The run as one line: pale once its steps have landed, blue where the runner went by. */
const DOWN = `smoothstep(.3, 1.1, clock - ${LAND.toFixed(1)} - at * ${SPREAD.toFixed(1)})`;
const CORE = `uniform float head, keep, clock, dim, blue; varying float side, at, sec, chosen; void main() { float behind = head - at, done = smoothstep(0., .004, behind) * keep; if (step(.5, done) != blue) discard; float e = 1. - smoothstep(.5, 1., abs(side)), near = behind >= 0. ? exp(-behind * 38.) * keep : 0., a = e * ${DOWN} * mix(.35, 1., dim); gl_FragColor = vec4(mix(mix(${PALE}, ${BLUE}, done), vec3(1.), near * .9) * a, a); }`;
/** The light around it. */
const GLOW = `uniform float head, keep, clock, dim; varying float side, at, sec, chosen; void main() { float e = max(0., 1. - abs(side)), behind = head - at, done = smoothstep(0., .012, behind) * keep, near = behind >= 0. ? exp(-behind * 26.) * keep : 0.; gl_FragColor = vec4(mix(vec3(.03, .08, .035), vec3(.003, .035, .3), done) * e * e * (1. + near) * ${DOWN} * dim, 0.); }`;
/** The other runs of the week, each with its own faint runner at the pace it really had. */
const GHOST = `uniform float head, whole, show; varying float side, at, sec, chosen; void main() { float e = 1. - smoothstep(.3, 1., abs(side)), d = head * whole / sec - at, run = d > 0. ? exp(-d * 14.) : 0.; vec3 c = mix(vec3(.12, .5, .15), vec3(1.), chosen > 0. ? .6 : run * .4); gl_FragColor = vec4(c * e * show * (chosen > 0. ? 1. : .34 + run * .3), 0.); }`;
const HEAD = 'uniform float px; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(px * 2.6 / -mv.z, 24., 110.); }';
const HEAD_INK = 'void main() { float d = length(gl_PointCoord - .5) * 2., core = 1. - smoothstep(.14, .22, d); gl_FragColor = vec4(mix(vec3(.12, .94, .01), vec3(1.), core) * max(core, pow(max(0., 1. - d), 2.4) * .8), core); }';
const over = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

/** The last run made of its own steps, over the other runs of its week. */
export class StepStage extends Stage {
  private u = { clock: { value: 0 }, px: { value: 1 }, dpr: { value: 1 }, size: { value: 0.2 }, radius: { value: 13 }, centre: { value: V(0, 9, 0) }, head: { value: -1 }, keep: { value: 1 }, res: { value: new THREE.Vector2(1, 1) }, whole: { value: 1 }, show: { value: 0 }, pick: { value: -1 }, dim: { value: 1 } };
  private all = new THREE.Group(); private floor = new THREE.Group(); private runner: THREE.Points; private marks: { l: Label; at: number }[] = []; private composer: EffectComposer; private bloom: UnrealBloomPass; private geo = new Geo(0, 0, 1); private half = 0; private box: THREE.Vector3[] = [];
  private steps: Steps | null = null; private track: number[][] = []; private others: MapRun[] = [];
  private abort = new AbortController(); private still = calm(); private visible = true; private paused = false; private seenIt: IntersectionObserver; private moved = false; private laid = 0; private ghosts = true; private ghostly = 1; private named = false; private view: { p: THREE.Vector3; t: THREE.Vector3; p0: THREE.Vector3 } | null = null;
  onStreets: (ok: boolean) => void = () => {};

  constructor(host: HTMLElement, inset: Inset) {
    super(host); this.inset = inset; this.scene.add(this.floor, this.all); this.scene.background = new THREE.Color('#061737');
    // The same light that the world of runs has.
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.6, 0.16);
    this.composer.addPass(new RenderPass(this.scene, this.camera)); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.runner = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: HEAD, fragmentShader: HEAD_INK, ...over }));
    this.runner.frustumCulled = false; this.runner.renderOrder = 7; this.runner.visible = false; this.scene.add(this.runner);
    this.controls.minDistance = 2; this.controls.maxDistance = 160;
    this.controls.addEventListener('start', () => { this.moved = true; this.flying = false; });
    this.seenIt = new IntersectionObserver((e) => { this.visible = e.at(-1)!.isIntersecting; if (this.visible) this.wake(); }); this.seenIt.observe(host);
  }

  /** `marks` are labels along the run, each at its part of the run's time. */
  setRun(steps: Steps, sec: number, others: MapRun[], marks: { text: string; at: number; end?: boolean }[]): number {
    this.abort.abort(); this.abort = new AbortController(); disposeTree(this.all); this.all.clear(); disposeTree(this.floor); this.floor.clear(); this.clearLabels(); this.laid = 0; this.named = false;
    this.steps = steps; this.u.whole.value = sec; const n = steps.at.length, lon0 = steps.lon[0], lonOf = (v: number) => lon0 + wrap(v - lon0);
    const range = (v: ArrayLike<number>) => { let a = Infinity, b = -Infinity; for (let i = 0; i < v.length; i++) { a = Math.min(a, v[i]); b = Math.max(b, v[i]); } return [a, b]; };
    const [a0, a1] = range(steps.lat), [o0, o1] = range(steps.lon.map(lonOf)), lat = (a0 + a1) / 2, k = EARTH / 360, half = Math.max(150, ((a1 - a0) * k) / 2, ((o1 - o0) * k * Math.cos((lat * Math.PI) / 180)) / 2);
    this.half = half; const geo = (this.geo = new Geo(lat, (o0 + o1) / 2, HALF / half));
    const xz = new Float32Array(n * 2); for (let i = 0; i < n; i++) xz.set(geo.xz(steps.lat[i], lonOf(steps.lon[i])), i * 2);
    // A run in another city would only be a line leaving the map.
    this.others = others.filter((r) => r.path && r.path.length > 1); const near = this.others.map((r) => r.path!.map(([la, lo]) => geo.xz(la, lonOf(lo)))), here = near.map((p) => p.some(([x, z]) => Math.hypot(x, z) < HALF * 2.2)); this.others = this.others.filter((_, i) => here[i]);
    const paths = near.filter((_, i) => here[i]), pts: number[][] = []; for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 300))) pts.push([xz[i * 2], xz[i * 2 + 1]]);
    // The run decides the frame; the rest of the week may widen it a little.
    const [x0, x1] = range(pts.map((p) => p[0])), [z0, z1] = range(pts.map((p) => p[1])), more = HALF * 0.3; this.box = [...pts, ...paths.flat().map(([x, z]) => [Math.max(x0 - more, Math.min(x1 + more, x)), Math.max(z0 - more, Math.min(z1 + more, z))])].map(([x, z]) => V(x, 0, z));

    const home = new Float32Array(n * 3), orbit = new Float32Array(n * 3), plan = new Float32Array(n * 4), foot = new Float32Array(n * 3), rnd = Math.random;
    for (let i = 0; i < n; i++) {
      const p = Math.max(0, i - 6) * 2, q = Math.min(n - 1, i + 6) * 2, dx = xz[q] - xz[p], dz = xz[q + 1] - xz[p + 1], l = Math.hypot(dx, dz) || 1, w = (i % 2 ? 1 : -1) * (0.07 + 0.11 * rnd()), at = steps.at[i];
      home.set([xz[i * 2], 0.02, xz[i * 2 + 1]], i * 3); foot.set([(-dz / l) * w, (dx / l) * w, at], i * 3);
      const far = Math.max(0.02, 0.25 + 0.8 * rnd() ** 0.6) * rnd() ** 0.45, lift = Math.asin((rnd() + rnd() + rnd()) / 1.5 - 1), r = far * Math.cos(lift), arm = Math.floor(rnd() * 2) / 2 - r * 0.6 + (rnd() + rnd() - 1) * (0.14 + 0.5 * Math.max(0, 1 - far / 0.45));
      orbit.set([r, arm * Math.PI * 2, far * Math.sin(lift)], i * 3); plan.set([LAND + at * SPREAD + rnd() * 0.8, 1.2 + rnd() * 0.7, rnd(), (rnd() * 2 - 1) * Math.PI], i * 4);
    }
    const g = new THREE.BufferGeometry(); for (const [name, v, s] of [['position', home, 3], ['orbit', orbit, 3], ['plan', plan, 4], ['foot', foot, 3]] as const) g.setAttribute(name, new THREE.BufferAttribute(v, s));
    this.u.size.value = 0.2 * Math.min(1.6, Math.max(1, (9000 / n) ** 0.3));
    const dots = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: STEP, fragmentShader: STEP_INK, ...over })); dots.frustumCulled = false; dots.renderOrder = 7;
    // On a phone the same route takes fewer pixels: fewer points and a thinner light, or its turns fray.
    const narrow = Math.max(0.4, Math.min(1, this.host.clientWidth / 900)), every = Math.max(1, Math.ceil(n / (700 * narrow))), own: number[][] = []; for (let i = 0; i < n; i += every) own.push([xz[i * 2], xz[i * 2 + 1], steps.at[i]]); own.push([xz[n * 2 - 2], xz[n * 2 - 1], 1]);
    // The watch shakes a little from second to second; the line does not have to.
    const fluid = own.map((p, i) => { const m = Math.min(3, i, own.length - 1 - i); let x = 0, z = 0; for (let j = i - m; j <= i + m; j++) { x += own[j][0]; z += own[j][1]; } return [x / (2 * m + 1), z / (2 * m + 1), p[2]]; }); this.track = fluid;
    if (paths.length) this.all.add(this.line(paths.map((p, j) => { let d = 0; const cum = p.map((q, i) => (d += i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0)); return { p: p.map((q, i) => [q[0], q[1], cum[i] / (d || 1)]), sec: this.others[j].sec }; }), 4, GHOST, 3));
    // The part already run is a layer of its own, so it stays on top also after several laps of the same circuit.
    this.all.add(this.line([{ p: fluid, sec }], 40 * narrow, GLOW, 4), this.line([{ p: fluid, sec }], 5.5, CORE, 5, 0), this.line([{ p: fluid, sec }], 6.5, CORE, 6, 1), dots);
    const put: THREE.Vector3[] = []; this.marks = []; for (const m of marks) { const [x, z] = this.on(m.at), v = V(x, 0, z); if (!m.end && put.some((o) => o.distanceTo(v) < 1.5)) continue; put.push(v); this.marks.push({ l: this.label(m.text, v, m.end ? 'pin' : 'mark'), at: m.at }); }
    this.moved = false; this.frameIt(); this.replay(); return this.others.length;
  }
  private line(list: { p: number[][]; sec: number }[], wide: number, ink: string, order: number, blue = 0) {
    const n = list.reduce((s, l) => s + l.p.length - 1, 0), a = new Float32Array(n * 3), b = new Float32Array(n * 3), info = new Float32Array(n * 4); let k = 0;
    list.forEach(({ p, sec }, j) => { for (let i = 1; i < p.length; i++, k++) { a.set([p[i - 1][0], 0.01, p[i - 1][1]], k * 3); b.set([p[i][0], 0.01, p[i][1]], k * 3); info.set([p[i - 1][2], p[i][2], sec, j], k * 4); } });
    const g = new THREE.InstancedBufferGeometry(); g.instanceCount = n; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]);
    g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 3)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 3)); g.setAttribute('info', new THREE.InstancedBufferAttribute(info, 4));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...this.u, wide: { value: wide }, blue: { value: blue } }, vertexShader: LINE, fragmentShader: ink, side: THREE.DoubleSide, ...over })); m.frustumCulled = false; m.renderOrder = order; return m;
  }

  /** Where the runner is at a part of the run's time. */
  private on(q: number): [number, number] { const l = this.track; let lo = 0, hi = l.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (l[m][2] <= q) lo = m; else hi = m; } const a = l[lo], b = l[hi], k = Math.max(0, Math.min(1, (q - a[2]) / (b[2] - a[2] || 1))); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }

  async setStreets(on: boolean) {
    disposeTree(this.floor); this.floor.clear(); this.dropLabels((l) => l.el.classList.contains('place')); this.named = false; this.laid = 0; if (!on || !this.steps) { this.wake(); return; }
    this.abort.abort(); this.abort = new AbortController(); const { signal } = this.abort, geo = this.geo, near = this.half * 1.9, far = this.half * 5;
    try {
      await document.fonts.ready; const font = getComputedStyle(this.host).fontFamily, fine = this.touch ? 2048 : 4096, text = this.host.clientWidth < 600 ? 2 : 1.25;
      const [a, b] = await Promise.all([loadPatch(geo, near, signal, 4), loadPatch(geo, far, signal)]);
      for (const [patch, px, y, order, hole, feather] of [[b, 2048, -0.03, -2, near / far, 0.6], [a, fine, -0.015, -1, 0, 0.2]] as const) {
        const m = await sheet(this.renderer, geo, patch, { px, y, order, tint: '#6f7993', hole, feather, labels: true, font, text }, signal); if (!m) return; if (signal.aborted) { disposeTree(m); return; } this.floor.add(m);
      }
      const apart = Math.max(1, 900 / this.host.clientWidth), taken: { x: number; z: number }[] = []; for (const p of places(geo, a, near)) { if (taken.some((o) => Math.abs(o.x - p.x) < 9 * apart && Math.abs(o.z - p.z) < 3 * apart)) continue; taken.push(p); this.label(p.text, V(p.x, 0, p.z), 'place').el.style.opacity = '0'; }
      this.named = true; this.onStreets(true); this.wake();
    } catch (e) { if (!signal.aborted) { console.warn(e); this.onStreets(false); } }
  }

  /** From the spinning steps again. */
  replay() { this.moved = false; this.frameIt(); this.u.clock.value = this.still ? 99 : 0; this.u.head.value = this.still ? 1 : -1; this.u.keep.value = 1; if (this.view && !this.still) this.flying = true; this.wake(); }
  /** Stops while something else needs the graphics card. */
  pause(on: boolean) { this.paused = on; this.wake(); }
  /** Shows or hides the other runs of the week. */
  setGhosts(on: boolean) { this.ghosts = on; if (!on) this.u.pick.value = -1; if (this.still) this.ghostly = +on; this.wake(); }
  /** Brings one run of the week forward. */
  light(id: string | null) { this.u.pick.value = id == null || !this.ghosts ? -1 : this.others.findIndex((r) => r.id === id); this.wake(); }

  private frameIt() {
    if (this.moved || !this.box.length || this.w < 2) return;
    const { position, target } = this.fitCentered(this.box, V(0, 1.45, 1), 1.1), back = position.clone().sub(target), d = back.length();
    // It starts lower and further away, to see the disc of steps from its side.
    this.view = { p: position, t: target, p0: target.clone().add(V(-0.35, 0.62, 1).normalize().multiplyScalar(d * 1.12)) };
    this.u.centre.value.set(target.x, d * 0.1, target.z); this.u.radius.value = d * 0.235; this.controls.target.copy(target);
    // The first size arrives after the steps have started to spin.
    if (!this.still && this.u.clock.value < GO) this.flying = true;
    if (!this.flying) { this.camera.position.copy(position); this.controls.update(); }
  }
  protected override onResize() { super.onResize(); const r = this.renderer.getPixelRatio(); this.u.px.value = (this.h * r) / (2 * Math.tan((this.camera.fov * Math.PI) / 360)); this.u.dpr.value = r; this.u.res.value.set(this.w, this.h); this.composer.setPixelRatio(r); this.composer.setSize(this.w, this.h); this.frameIt(); }
  protected override draw() { this.composer.render(); }

  protected override frame(dt: number) {
    const { u, steps: s } = this; if (!s || !this.visible || this.paused) return false;
    if (!this.still) u.clock.value += dt; const t = u.clock.value;
    if (this.view && this.flying) {
      // The map turns the same way as the steps above it, and stops with north up once they are down.
      const k = smoothstep(t, 1.2, GO - 0.4), { p, p0, t: at } = this.view, seat = p0.clone().lerp(p, k).sub(at).applyAxisAngle(V(0, 1, 0), -TURN * (1 - THREE.MathUtils.smootherstep(t, -0.6, GO)));
      this.camera.position.copy(at).add(seat); this.camera.lookAt(at); if (t >= GO) this.flying = false;
    }
    const lap = this.still ? RUN : Math.max(0, t - GO) % (RUN + REST), q = Math.min(1, lap / RUN), going = this.still || t >= GO;
    u.head.value = going ? q * 1.0001 : -1; u.keep.value = this.still ? 1 : 1 - smoothstep(lap, RUN + REST - 0.9, RUN + REST); this.ghostly += Math.sign(+this.ghosts - this.ghostly) * Math.min(Math.abs(+this.ghosts - this.ghostly), dt / 0.4); u.show.value = this.ghostly * (this.still ? 1 : smoothstep(t, LAND + 0.8, GO)); u.dim.value = u.pick.value >= 0 ? 0.35 : 1;
    // The map comes up from the dark as the steps fall on it.
    if (this.floor.children.length > 1) this.laid = this.still ? 1 : Math.min(1, this.laid + dt / 0.9); const lit = this.laid * (this.still ? 1 : 0.5 + 0.5 * smoothstep(t, LAND - 0.3, GO - 0.6));
    for (const m of this.floor.children as THREE.Mesh[]) (m.material as THREE.MeshBasicMaterial).opacity = lit;
    for (const l of this.labels) if (l.el.classList.contains('place')) l.el.style.opacity = String(this.named ? Math.max(0, lit * 1.4 - 0.6) : 0);
    const [x, z] = this.on(q); this.runner.visible = going && lap < RUN + REST - 0.9; this.runner.position.set(x, 0.05, z);
    for (const { l, at } of this.marks) { l.el.style.opacity = String(this.still ? 1 : smoothstep(t, LAND + at * SPREAD + 0.7, LAND + at * SPREAD + 1.1)); l.el.toggleAttribute('data-on', going && q >= at && u.keep.value > 0.5); }
    return !this.still || (this.floor.children.length > 0 && this.laid < 1);
  }
  override dispose() { this.abort.abort(); this.seenIt.disconnect(); this.bloom.dispose(); this.composer.dispose(); super.dispose(); }
}
