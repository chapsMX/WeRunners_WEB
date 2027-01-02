// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/three/flow.ts).
// The last run as a video: the route is a line of light that flows over the streets, like those in the world of runs. One take that loops.
// Nothing is remembered from one frame to the next: every position comes from the time, so any moment can be drawn on its own.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { clamp, DIVE, drawnAt, END, FPS, GO, headAt, mix, N, part, pick, smooth, soft, T } from './flow';
import type { Flow } from './flow';
import { AREA, FRAME } from './overlay';
import type { Sight } from './overlay';
import { cityOf, namesOf, ROADS } from './cityflow';
import type { City } from './cityflow';
import { Geo } from '../map/geo';
import { disposeTree } from '../map/stage';
import { loadPatch } from '../map/streets';

const TAU = Math.PI * 2, TILT = 1.02, num = (v: number) => v.toFixed(4);
const V = (x = 0, y = 0) => new THREE.Vector2(x, y), add = { transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation } as const;
const QUAD = 'varying vec2 u; void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const PAVED: Record<string, [wide: number, ink: string]> = { path: [0.3, '#0b2a58'], service: [0.4, '#0b2a58'], minor: [0.9, '#0c2552'], tertiary: [1.3, '#123470'], secondary: [1.7, '#164084'], primary: [2.1, '#1a4a98'], trunk: [2.5, '#1d52a6'], motorway: [2.6, '#1d52a6'] };
/** Lets the page breathe between the heavy parts. */
const rest = () => new Promise((ok) => setTimeout(ok));

export class FlowStage {
  /** Phones get a smaller map (Safari on iPhone has no bigger canvas) and fewer instants per frame, so the video doesn't take minutes. */
  private readonly phone = matchMedia('(pointer: coarse)').matches;
  readonly wide: boolean; readonly flow: Flow; mapped = false;
  private W: number; private H: number; private focal: number; private shift: number;
  private renderer: THREE.WebGLRenderer; private camera: THREE.PerspectiveCamera; private scene = new THREE.Scene(); private one: THREE.WebGLRenderTarget; private sum: THREE.WebGLRenderTarget; private adder: FullScreenQuad; private last: FullScreenQuad; private bloom: UnrealBloomPass;
  private X: number[]; private Z: number[]; private geo: Geo; private SX: number[]; private SZ: number[]; private HEAD: number[]; private home: { a: number; d: number; l: number[] }; private low: number; private reach: number;
  private u; private best = { value: 0 }; private pins: THREE.BufferGeometry; private names: ReturnType<typeof namesOf> = []; private near = 0; private abort = new AbortController(); private v = new THREE.Vector3();

  constructor(flow: Flow, wide: boolean) {
    this.flow = flow; this.wide = wide; const { w: W, h: H, focal, shift } = FRAME(wide); this.W = W; this.H = H; this.focal = focal; this.shift = shift;
    this.camera = new THREE.PerspectiveCamera((Math.atan(H / 2 / focal) * 360) / Math.PI, W / H, 1, 9000); this.lens();
    // The scale of the scene follows the run, so 3 km and a marathon go by at the same speed on screen.
    const span = (v: number[]) => { const a = Math.min(...v), b = Math.max(...v); return [(a + b) / 2, a, b]; }, [lat, a0, a1] = span(flow.lat), [lon, o0, o1] = span(flow.lon), cos = Math.cos((lat * Math.PI) / 180), half = 111320 * Math.max((a1 - a0) / 2, ((o1 - o0) / 2) * cos, 20);
    this.geo = new Geo(lat, lon, Math.min(1.5, Math.max(1074 / (flow.units * flow.per), 90 / half))); const at = flow.lat.map((la, i) => this.geo.xz(la, flow.lon[i])), X = (this.X = at.map((p) => p[0])), Z = (this.Z = at.map((p) => p[1])); this.reach = Math.max(...X.map(Math.abs), ...Z.map(Math.abs));

    // The camera: over the whole route, or gliding with it.
    this.home = this.fit(); this.low = Math.min(300, this.home.d * 0.6);
    const blur = (v: number[], s: number) => { const r = Math.ceil(s * 3), k = Array.from({ length: r * 2 + 1 }, (_, i) => Math.exp(-(((i - r) / s) ** 2) / 2)); return v.map((_, i) => { let a = 0, n = 0; for (let j = -r; j <= r; j++) { a += v[clamp(i + j, 0, N - 1)] * k[j + r]; n += k[j + r]; } return a / n; }); }, ahead = (v: number[]) => blur(v.map((_, i) => v[Math.min(N - 1, i + 6)] - v[Math.max(0, i - 6)]), 46);
    this.SX = blur(X, 20); this.SZ = blur(Z, 20); const dx = ahead(X), dz = ahead(Z), turn: number[] = []; dx.forEach((x, i) => { let a = Math.atan2(x, -dz[i]); if (i) a += TAU * Math.round((turn[i - 1] - a) / TAU); turn.push(a); });
    // Laps of a track would make it spin: no more than 75 degrees a second.
    const head = blur(blur(turn, 95), 40), spin = Math.max(...head.map((a, i) => (i ? Math.abs(a - head[i - 1]) : 0))) * ((N - 1) / (END - GO)) * 1.3, calm = Math.min(0.7, 1.3 / (spin || 1)); this.HEAD = head.map((a) => a * calm);

    this.renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: false, powerPreference: 'high-performance' }); this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false); this.renderer.autoClear = false;
    const waves = [[GO, X[0], Z[0], 1.5], ...this.stops().map((m) => [m.t, pick(X, m.p), pick(Z, m.p), m === flow.best ? 1.5 : 1]), [END, X[N - 1], Z[N - 1], 2.2]];
    this.u = { t: { value: 0 }, head: { value: 0 }, drawn: { value: 1 }, at: { value: V() }, near: { value: 0 }, waves: { value: waves.map((w) => new THREE.Vector4(...w)) } };
    this.route(); this.pins = this.ends();

    const target = () => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false }); this.one = target(); this.sum = target(); this.bloom = new UnrealBloomPass(V(W, H), 0.2, 0.55, 0);
    this.adder = new FullScreenQuad(new THREE.ShaderMaterial({ ...add, uniforms: { m: { value: this.one.texture }, k: { value: 1 } }, vertexShader: QUAD, fragmentShader: 'uniform sampler2D m; uniform float k; varying vec2 u; void main(){gl_FragColor=vec4(texture2D(m,u).rgb*k,1.);}' }));
    // Light into colour, darker where the words go.
    const shade = wide ? 'float q=smoothstep(.35,1.1,length(u*vec2(2.1,1.9))); l*=mix(.22,1.,q)*mix(.45,1.,smoothstep(.4,1.,length((u-vec2(0.,1.))*vec2(2.2,3.4))))*mix(.35,1.,smoothstep(.4,1.,length((u-vec2(1.,0.))*vec2(2.6,5.)))); bg*=mix(.72,1.,q);' : 'l*=mix(.12,1.,smoothstep(.12,.40,u.y))*mix(.25,1.,smoothstep(.97,.80,u.y)); bg*=mix(.72,1.,smoothstep(.1,.42,u.y));';
    this.last = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, uniforms: { m: { value: this.sum.texture }, n: { value: 0 } }, vertexShader: QUAD, fragmentShader: `uniform sampler2D m; uniform float n; varying vec2 u; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ float r=length((u-${wide ? 'vec2(.6,.5))*vec2(1.35,1.)' : 'vec2(.5,.6))*vec2(1.,1.35)'}); vec3 bg=mix(vec3(0.,.150,.375),vec3(0.,.060,.185),smoothstep(0.,.8,r)), l=texture2D(m,u).rgb; ${shade} float hot=max(0.,max(l.r,max(l.g,l.b))-1.15); l+=hot*vec3(.3,.16,.26); vec3 c=1.-(1.-bg)*exp(-l*1.35); c+=(h(gl_FragCoord.xy+n*7.13)-.5)*.014; gl_FragColor=vec4(c,1.); }` }));
  }

  /** The miles that show up on the way: those marked, and the fastest in place of one right next to it. */
  stops() { const { marks, best } = this.flow, extra = best && !best.shown && best.p > 0 && best.p < 1 ? best : null; return marks.filter((m) => m === extra || (m.shown && !(extra && Math.abs(m.n - extra.n) < 2))); }

  // ---- camera
  private lens(x = 0, y = 0) { this.camera.setViewOffset(this.W, this.H, x - this.shift, y, this.W, this.H); }
  private aim(l: number[], a: number, e: number, d: number) { const c = this.camera; c.position.set(l[0] - Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d, l[1] + Math.cos(a) * Math.cos(e) * d); c.lookAt(l[0], 0, l[1]); c.updateMatrixWorld(); }
  /** Where a point of the scene falls on the picture. */
  private spot = (x: number, y: number, z: number): [number, number] => { this.v.set(x, y, z).project(this.camera); return [(this.v.x * 0.5 + 0.5) * this.W, (0.5 - this.v.y * 0.5) * this.H]; };
  /** The view that holds the whole route closest, turning it a little if that helps. */
  private fit() {
    const [bx0, by0, bx1, by1] = FRAME(this.wide).box; let best: { a: number; d: number; l: number[] } | null = null;
    for (let a = -0.5; a <= 0.5; a += 0.05) {
      let l = [0, 0], d = 900;
      for (let q = 0; q < 16; q++) {
        this.aim(l, a, TILT, d); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < N; i += 5) { const [x, y] = this.spot(this.X[i], 0, this.Z[i]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        const k = Math.max((x1 - x0) / (bx1 - bx0), (y1 - y0) / (by1 - by0)), u = d / this.focal, dx = ((x0 + x1 - bx0 - bx1) / 2) * u, dy = (((y0 + y1 - by0 - by1) / 2) * u) / Math.sin(TILT); l = [l[0] + Math.cos(a) * dx - Math.sin(a) * dy, l[1] + Math.sin(a) * dx + Math.cos(a) * dy]; d *= mix(1, k, 0.8);
      }
      if (!best || d < best.d) best = { a, d, l };
    }
    return best!;
  }
  /** Moves the camera to where it is at a moment. The end leads back to the start. */
  private view(t: number) {
    const { home, HEAD, low } = this, early = t < 8, tau = early ? t : t - T, p = headAt(t), n = early ? soft(part(t, DIVE - 0.25, GO + 0.55)) : 1 - soft(part(t, END - 2.1, END + 1.2)), m = early ? soft(part(t, DIVE - 0.35, GO - 0.75)) : 1 - soft(part(t, END - 1.7, END + 1.35));
    const own = home.a + 0.045 * tau, to = early ? HEAD[0] : HEAD[N - 1], a = mix(own + TAU * Math.round((to - own) / TAU), pick(HEAD, p), n), d = Math.exp(mix(Math.log(home.d * (1 - 0.012 * tau)), Math.log(low * (1 + 0.2 * Math.sin(p * 15 - 1.2))), n)), e = mix(TILT, 0.74 + 0.08 * Math.sin(p * 11), n), down = 0.05 * d * n;
    this.aim([mix(home.l[0], pick(this.SX, p), m) - Math.sin(a) * down, mix(home.l[1], pick(this.SZ, p), m) + Math.cos(a) * down], a, e, d); this.near = n;
  }

  // ---- what is in the scene
  /** Shared by everything that moves. */
  private get common() {
    const n = this.u.waves.value.length; return `uniform float t,head,drawn,near; uniform vec2 at; uniform vec4 waves[${n}];
const vec3 LIME=vec3(.125,.94,.004), WHITE=vec3(.95,1.,.93); const float T=${num(T)};
float P(float x,float a,float b){return clamp((x-a)/(b-a),0.,1.);} float S(float x){return x*x*(3.-2.*x);}
/** What the run does to the map: a ring at the start, at each mile and at the finish. */
float rings(vec2 q){ float lit=0.; for(int i=0;i<${n};i++){ float a=t-waves[i].x; if(a<0.||a>2.4)continue; float d=distance(q,waves[i].yz), R=a*95.*(1.-a*.12)*(i==${n - 1}?1.9:1.), k=(d-R)/(5.+a*7.); lit+=exp(-k*k)*exp(-a*1.5)*waves[i].w*S(P(a,0.,.12)); } return lit; }
`;
  }

  /** Adds the city around the route. False when it could not be loaded. */
  async city(): Promise<boolean> {
    const { signal } = this.abort, half = Math.max(260, this.reach * 2.6) / this.geo.s;
    try { const patch = await loadPatch(this.geo, half, signal, 8); await rest(); if (signal.aborted) return false; const city = cityOf(this.geo, patch); await rest(); if (signal.aborted) return false; this.ground(city); this.names = namesOf(city, this.X, this.Z); return (this.mapped = true); }
    catch (e) { if (!signal.aborted) console.warn(e); return false; }
  }
  /** Parks, water and the streets, which light up when a ring goes by. */
  private ground(city: City) {
    const px = Math.min(this.phone ? 4096 : 6144, this.renderer.capabilities.maxTextureSize), c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d')!, k = px / (city.half * 2), trace = (l: number[]) => { for (let q = 0; q < l.length; q += 2) g[q ? 'lineTo' : 'moveTo'](px / 2 + l[q] * k, px / 2 + l[q + 1] * k); }; g.fillStyle = '#000'; g.fillRect(0, 0, px, px); g.lineJoin = g.lineCap = 'round';
    for (const [areas, ink] of [[city.green, '#04203f'], [city.water, '#0a4aa8']] as const) { g.fillStyle = ink; for (const rings of areas) { g.beginPath(); for (const l of rings) { trace(l); g.closePath(); } g.fill('evenodd'); } }
    for (const kind of ROADS) { const [wide, ink] = PAVED[kind]; g.strokeStyle = ink; g.lineWidth = Math.max(1.6, wide * k); g.beginPath(); (city.roads[kind] ?? []).forEach(trace); g.stroke(); }
    const f = g.createRadialGradient(px / 2, px / 2, px * 0.3, px / 2, px / 2, px / 2); f.addColorStop(0, 'transparent'); f.addColorStop(1, '#000'); g.fillStyle = f; g.fillRect(0, 0, px, px);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.NoColorSpace; map.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); const s = city.half * 2;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...add, uniforms: { ...this.u, m: { value: map } }, vertexShader: 'varying vec2 q; varying vec2 w; void main(){ q=uv; w=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: `${this.common}uniform sampler2D m; varying vec2 q; varying vec2 w; void main(){ float d=distance(w,at), lit=rings(w); vec3 l=texture2D(m,q).rgb; gl_FragColor=vec4(l*mix(.78,.6,near)+l*vec3(.3,1.2,.15)*exp(-d*d/900.)*near*.5+l*vec3(.9,2.2,.6)*lit+LIME*lit*.035,1.); }` })); floor.renderOrder = -2; this.scene.add(floor); this.renderer.initTexture(map); c.width = c.height = 0;
  }
  /** The route: a line, the glow around it, and the light that runs along both. */
  private route() {
    const { X, Z, flow: { heat, best } } = this, g = new THREE.InstancedBufferGeometry(), A = new Float32Array((N - 1) * 4), B = new Float32Array((N - 1) * 4);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = N - 1;
    for (let i = 0; i < N - 1; i++) { A.set([X[i], Z[i], i / (N - 1), heat[i]], i * 4); B.set([X[i + 1], Z[i + 1], (i + 1) / (N - 1), heat[i + 1]], i * 4); } g.setAttribute('A', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('B', new THREE.InstancedBufferAttribute(B, 4));
    const vary = 'varying float v,edge,p,fast,is;', away = '{gl_Position=vec4(2.,2.,2.,1.);return;}';
    // Two lights go around the whole route, whole laps in the length of the video, each with its tail. The runner has its own.
    const flow = 'float x=fract(2.*(t*4./T-p))*.5, wave=exp(-x/.05)*S(P(x,0.,.004)), age=max(0.,drawn-p), front=exp(-age*26.)*step(.0001,drawn)*step(drawn,.9999), run=clamp(wave*.75+front,0.,1.);';
    for (const [halo, ink] of [[1, 'float e=max(0.,1.-abs(v)/edge); gl_FragColor=vec4(LIME*e*e*(.16+.12*fast+.6*run+.15*is),1.);'], [0, 'vec3 c=mix(LIME*(1.+.5*fast+run*.8),WHITE*1.5,clamp(run*run*.85+is,0.,1.)); float a=clamp(edge-abs(v),0.,1.); gl_FragColor=vec4(c*a,a);']] as const) {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...add, ...(halo ? { blendEquation: THREE.MaxEquation } : { blendDst: THREE.OneMinusSrcAlphaFactor }), uniforms: { ...this.u, best: { value: V(best?.from ?? 2, best?.p ?? 2) }, lit: this.best }, vertexShader: `${this.common}${vary} uniform vec2 best; uniform float lit; attribute vec4 A,B; void main(){ if(A.z>=drawn)${away} float f=min(1.,(drawn-A.z)/(B.z-A.z)); vec4 q=mix(A,B,f), z=position.x<.5?A:q;
 vec4 a=projectionMatrix*viewMatrix*vec4(A.x,.4,A.y,1.), b=projectionMatrix*viewMatrix*vec4(q.x,.4,q.y,1.); if(a.w<4.||b.w<4.)${away} vec2 r=vec2(${num(this.W / 2)},${num(this.H / 2)}), s=a.xy/a.w*r, e=b.xy/b.w*r, d=e-s; float l=length(d); d=l>1e-4?d/l:vec2(1.,0.);
 p=z.z; fast=z.w; is=step(best.x,A.z)*step(A.z,best.y)*lit; float fresh=exp(-(drawn-p)*34.)*step(.0001,head)*step(head,.9999), w=mix(8.,11.,near)*(1.+fresh*.6+is*.7); edge=${halo ? 'w*4.5' : 'w*.5+1.'}; v=position.y*edge; vec4 o=position.x<.5?a:b; vec2 x=(position.x<.5?s-d*.6:e+d*.6)+vec2(-d.y,d.x)*v; gl_Position=vec4(x/r*o.w,0.,o.w); }`, fragmentShader: `${this.common}${vary} void main(){ ${flow} ${ink} }` })); m.frustumCulled = false; m.renderOrder = 2 - halo; this.scene.add(m);
    }
  }
  /** Start, finish and the runner. */
  private ends() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(9), 3));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ ...add, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'attribute vec3 kind; varying vec3 k; void main(){ k=kind; gl_PointSize=kind.x+2.; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 k; void main(){ float d=length(gl_PointCoord-.5)*(k.x+2.), r=k.x*.5, a=clamp(r-d,0.,1.), core=clamp(r*.62-d,0.,1.); vec3 c=k.y<.5?mix(vec3(.0,.02,.08),vec3(.3,2.4,.01),core):mix(vec3(.0,.02,.08),vec3(2.4),core); gl_FragColor=vec4(c*a,a)*k.z; }' })); m.frustumCulled = false; m.renderOrder = 5; this.scene.add(m); return g;
  }

  private set(t: number) {
    this.view(t); const { u, X, Z } = this, d = drawnAt(t), h = headAt(t), p = t < GO ? d : h, x = pick(X, p), z = pick(Z, p); u.t.value = t; u.head.value = t < GO ? 0 : h; u.drawn.value = d; u.near.value = this.near; u.at.value.set(x, z);
    this.best.value = smooth(part(t, END + 0.7, END + 1.2)) + (t < DIVE + 0.3 ? 1 - smooth(part(t, DIVE - 0.2, DIVE + 0.2)) : 0);
    const beat = 1 + 0.16 * Math.max(0, Math.sin(t * TAU * 2.5)), shut = this.flow.from > 0, done = t < GO ? 1 - part(t, DIVE, DIVE + 0.3) : part(t, END, END + 0.2), { position, kind } = this.pins.attributes;
    position.array.set([X[0], 0.8, Z[0], X[N - 1], 0.8, Z[N - 1], x, 0.8, z]); kind.array.set([30, 0, shut ? 0 : 1, 32, 1, shut ? 0 : done, mix(30, 40, this.near) * beat, 1, +(t > DIVE && t < END)]); position.needsUpdate = kind.needsUpdate = true;
  }
  /** Draws one moment on `g`. `fine` blends many instants into each frame, as a camera does; without it, it is fast enough to play. Returns what the words over it need to know. */
  draw(g: CanvasRenderingContext2D, t: number, n: number, fine: boolean): Sight {
    const { renderer: r, camera, adder } = this, quick = (t > DIVE && t < GO + 0.6) || (t > END - 1.6 && t < END + 1), sub = fine ? (this.phone ? (quick ? 9 : 5) : quick ? 14 : 9) : 1; (adder.material as THREE.ShaderMaterial).uniforms.k.value = 1 / sub; r.setRenderTarget(this.sum); r.setClearColor(0, 1); r.clear();
    for (let j = 0; j < sub; j++) { this.set((t + ((j / sub) * 0.5) / FPS) % T); if (fine) this.lens(((j * 0.618) % 1) - 0.5, ((j * 0.382 + 0.2) % 1) - 0.5); r.setRenderTarget(this.one); r.clear(); r.render(this.scene, camera); r.setRenderTarget(this.sum); adder.render(r); } this.lens();
    this.bloom.render(r, null as never, this.sum, 0, false); (this.last.material as THREE.ShaderMaterial).uniforms.n.value = n % 97; r.setRenderTarget(null); this.last.render(r);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.shadowBlur = 0; g.drawImage(r.domElement, 0, 0); this.set(t);
    return { t, near: this.near, spot: (p, y = 0.4) => this.spot(pick(this.X, p), y, pick(this.Z, p)), names: this.names.map((m) => ({ text: m.text, at: this.spot(m.x, 0, m.z) })), area: AREA(this.wide), mapped: this.mapped };
  }
  dispose() { this.abort.abort(); disposeTree(this.scene); this.one.dispose(); this.sum.dispose(); this.bloom.dispose(); for (const q of [this.adder, this.last]) { q.material.dispose(); q.dispose(); } this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
