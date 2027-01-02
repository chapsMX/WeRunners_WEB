// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/three/streets.ts).
// Paints open street data (OpenFreeMap, from OpenStreetMap) in our own colours. The browser asks for the tiles directly.
import * as THREE from 'three';
import { VectorTile } from '@mapbox/vector-tile';
import type { VectorTileFeature } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import type { Geo } from './geo';
import { EARTH } from './geo';

const LAND = '#0a2150', GREEN = '#0d3450', WATER = '#0b4687';
const ROADS: Record<string, [metres: number, color: string]> = {
  path: [2.2, '#24467f'], track: [2.5, '#24467f'], service: [3.5, '#23437c'], minor: [7, '#2a4e8e'], tertiary: [9.5, '#33599d'],
  secondary: [12, '#3b64ab'], primary: [15, '#436eb8'], trunk: [18, '#4775c1'], motorway: [20, '#4775c1'],
};
const ORDER = Object.keys(ROADS);
interface Tile { x: number; y: number; vt: VectorTile }
export interface Patch { z: number; half: number; tiles: Tile[] }

let template: Promise<string> | null = null;
/** The address of this week's tiles. Asked once per visit. */
function tileUrl(): Promise<string> {
  template ??= fetch('https://tiles.openfreemap.org/planet', { signal: AbortSignal.timeout(15000) })
    .then((res) => { if (!res.ok) throw new Error(`tiles ${res.status}`); return res.json(); })
    .then((json: { tiles: string[] }) => json.tiles[0]);
  template.catch(() => { template = null; });
  return template;
}
async function load(z: number, x: number, y: number, signal: AbortSignal): Promise<Tile | null> {
  const url = (await tileUrl()).replace('{z}', `${z}`).replace('{x}', `${x}`).replace('{y}', `${y}`), res = await fetch(url, { signal });
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok) throw new Error(`tile ${res.status}`);
  const buf = await res.arrayBuffer();
  return buf.byteLength ? { x, y, vt: new VectorTile(new PbfReader(new Uint8Array(buf))) } : null;
}
/** Loads the tiles covering a square of `half` metres to each side of the origin, about `across` tiles to a side. */
export async function loadPatch(geo: Geo, half: number, signal: AbortSignal, across = 3): Promise<Patch> {
  const circ = EARTH * geo.cos, z = Math.max(4, Math.min(14, Math.floor(Math.log2((circ * across) / (half * 2))))), n = 2 ** z, size = circ / n;
  const cx = geo.mx * n, cy = geo.my * n, r = half / size, jobs: Promise<Tile | null>[] = [];
  for (let x = Math.floor(cx - r); x <= cx + r; x++) for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(n - 1, cy + r); y++) jobs.push(load(z, ((x % n) + n) % n, y, signal).then((t) => t && { ...t, x }));
  return { z, half, tiles: (await Promise.all(jobs)).filter((t) => t != null) };
}

interface Look { hole: number; feather: number; labels: boolean; font: string; /** Makes street names bigger, for maps seen from far away. */ text?: number }
/** The same picture, painted a little per frame so the animation on screen does not stop. */
async function paintSlowly(geo: Geo, patch: Patch, px: number, opts: Look, signal: AbortSignal) {
  const job = strokes(geo, patch, px, opts); let from = performance.now(), r = job.next();
  while (!r.done && !signal.aborted) { if (performance.now() - from > 5) { await new Promise((ok) => setTimeout(ok, 12)); from = performance.now(); } r = job.next(); }
  return r.done ? r.value : null;
}
function* strokes(geo: Geo, patch: Patch, px: number, opts: Look): Generator<void, HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const g = canvas.getContext('2d')!, n = 2 ** patch.z, size = (EARTH * geo.cos) / n, k = px / (patch.half * 2);
  g.fillStyle = LAND; g.fillRect(0, 0, px, px);
  g.lineJoin = g.lineCap = 'round';
  const at = (t: Tile, extent: number) => { const s = (size * k) / extent, ox = px / 2 + (t.x - geo.mx * n) * size * k, oy = px / 2 + (t.y - geo.my * n) * size * k; return (p: { x: number; y: number }): [number, number] => [ox + p.x * s, oy + p.y * s]; };
  const each = (layer: string, fn: (f: VectorTileFeature, P: ReturnType<typeof at>, t: Tile) => void) => {
    for (const t of patch.tiles) { const l = t.vt.layers[layer]; if (l) for (let i = 0; i < l.length; i++) { const f = l.feature(i); fn(f, at(t, f.extent), t); } }
  };
  const trace = (f: VectorTileFeature, P: ReturnType<typeof at>, close: boolean) => {
    g.beginPath();
    for (const ring of f.loadGeometry()) { ring.forEach((p, i) => { const [x, y] = P(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); if (close) g.closePath(); }
  };
  each('landcover', (f, P) => { if (/grass|wood|farmland/.test(String(f.properties.class))) { g.fillStyle = GREEN; trace(f, P, true); g.fill('evenodd'); } }); yield;
  each('park', (f, P) => { if (f.type === 3) { g.fillStyle = GREEN; trace(f, P, true); g.fill('evenodd'); } }); yield;
  each('landuse', (f, P) => { if (/pitch|cemetery|stadium|track/.test(String(f.properties.class))) { g.fillStyle = '#10405c'; trace(f, P, true); g.fill('evenodd'); } }); yield;
  each('water', (f, P) => { if (f.properties.brunnel !== 'tunnel') { g.fillStyle = WATER; trace(f, P, true); g.fill('evenodd'); } }); yield;
  each('waterway', (f, P) => { if (f.properties.brunnel !== 'tunnel') { g.strokeStyle = WATER; g.lineWidth = Math.max(1, (f.properties.class === 'river' ? 14 : 4) * k); trace(f, P, false); g.stroke(); } }); yield;
  for (const cls of ORDER) {
    const [m, color] = ROADS[cls];
    g.strokeStyle = color; g.lineWidth = Math.max(cls === 'path' || cls === 'service' ? 0.7 : 1.3, m * k);
    each('transportation', (f, P) => { if (f.type === 2 && f.properties.class === cls && f.properties.brunnel !== 'tunnel') { trace(f, P, false); g.stroke(); } });
    yield;
  }
  if (opts.labels) names(g, px, each, opts.hole, opts.font, opts.text);
  // Edges fade into the page.
  g.globalCompositeOperation = 'destination-in';
  const c = px / 2, fade = g.createRadialGradient(c, c, c * (1 - opts.feather), c, c, c);
  fade.addColorStop(0, '#000'); fade.addColorStop(1, 'transparent');
  g.fillStyle = fade; g.fillRect(0, 0, px, px);
  return canvas;
}

/** One painted patch as a sheet on the floor. Starts out invisible. */
export async function sheet(renderer: THREE.WebGLRenderer, geo: Geo, patch: Patch, { px, y, order, tint, ...look }: Look & { px: number; y: number; order: number; tint: string }, signal: AbortSignal) {
  const cv = await paintSlowly(geo, patch, Math.min(px, renderer.capabilities.maxTextureSize), look, signal);
  if (!cv || signal.aborted) return null;
  const map = new THREE.CanvasTexture(cv), side = patch.half * 2 * geo.s; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(side, side).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, color: tint, transparent: true, opacity: 0, depthWrite: false })); m.position.y = y; m.renderOrder = order;
  return m;
}
function names(g: CanvasRenderingContext2D, px: number, each: (l: string, fn: (f: VectorTileFeature, P: (p: { x: number; y: number }) => [number, number]) => void) => void, hole: number, font: string, grow = 1) {
  const items: { text: string; x: number; y: number; a: number; size: number; rank: number; ink: string }[] = [], u = (px / 4096) * grow;
  each('transportation_name', (f, P) => {
    const cls = String(f.properties.class), text = String(f.properties['name:latin'] ?? f.properties.name ?? ''), big = /motorway|trunk|primary|secondary/.test(cls), mid = cls === 'tertiary';
    if (!text || f.type !== 2) return;
    const size = (big ? 34 : mid ? 28 : 21) * u;
    for (const line of f.loadGeometry()) {
      const pts = line.map(P) as [number, number][];
      // The straightest long stretch carries the name.
      let best = 0, seg: [number, number][] | null = null;
      for (let i = 1; i < pts.length; i++) {
        let j = i; const dir = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
        while (j + 1 < pts.length) { const d = Math.atan2(pts[j + 1][1] - pts[j][1], pts[j + 1][0] - pts[j][0]); if (Math.abs(Math.atan2(Math.sin(d - dir), Math.cos(d - dir))) > 0.14) break; j++; }
        const len = Math.hypot(pts[j][0] - pts[i - 1][0], pts[j][1] - pts[i - 1][1]);
        if (len > best) { best = len; seg = [pts[i - 1], pts[j]]; }
        i = j;
      }
      if (!seg || best < text.length * size * 0.5) continue;
      let a = Math.atan2(seg[1][1] - seg[0][1], seg[1][0] - seg[0][0]);
      if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
      items.push({ text, x: (seg[0][0] + seg[1][0]) / 2, y: (seg[0][1] + seg[1][1]) / 2, a, size, rank: big ? 1 : mid ? 2 : 3, ink: big ? '#b9cdf3' : '#8ea9dc' });
    }
  });
  const boxes: number[][] = [], used = new Map<string, [number, number][]>();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const it of items.sort((a, b) => a.rank - b.rank)) {
    if (!it.text || (hole && Math.max(Math.abs(it.x - px / 2), Math.abs(it.y - px / 2)) < (hole * px) / 2)) continue;
    if (used.get(it.text)?.some(([x, y]) => Math.hypot(x - it.x, y - it.y) < 700 * u)) continue;
    g.font = `${it.rank ? 560 : 640} ${it.size}px ${font}`;
    const w = g.measureText(it.text).width, hw = (Math.abs(Math.cos(it.a)) * w + Math.abs(Math.sin(it.a)) * it.size) / 2 + 6 * u, hh = (Math.abs(Math.sin(it.a)) * w + Math.abs(Math.cos(it.a)) * it.size) / 2 + 6 * u;
    const box = [it.x - hw, it.y - hh, it.x + hw, it.y + hh];
    if (boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
    boxes.push(box); used.set(it.text, [...(used.get(it.text) ?? []), [it.x, it.y]]);
    g.save(); g.translate(it.x, it.y); g.rotate(it.a);
    g.strokeStyle = 'rgb(8 27 66 / .85)'; g.lineWidth = it.size * 0.22; g.strokeText(it.text, 0, 0);
    g.fillStyle = it.ink; g.fillText(it.text, 0, 0); g.restore();
  }
}

/** Neighbourhood names, nearest first. They float above the buildings, so they are not painted. */
export function places(geo: Geo, patch: Patch, radius: number) {
  const n = 2 ** patch.z, size = (EARTH * geo.cos) / n, out: { text: string; x: number; z: number; d: number }[] = [];
  for (const t of patch.tiles) {
    const l = t.vt.layers.place;
    for (let i = 0; l && i < l.length; i++) {
      const f = l.feature(i), p = f.loadGeometry()[0]?.[0], text = String(f.properties['name:latin'] ?? f.properties.name ?? '');
      if (!p || !text || !/city|town|village|suburb|neighbourhood|quarter/.test(String(f.properties.class)) || out.some((o) => o.text === text)) continue;
      const x = (t.x + p.x / f.extent - geo.mx * n) * size, z = (t.y + p.y / f.extent - geo.my * n) * size, d = Math.hypot(x, z);
      if (d < radius) out.push({ text, x: x * geo.s, z: z * geo.s, d });
    }
  }
  return out.sort((a, b) => a.d - b.d).slice(0, 14);
}


/** Every building within `radius` metres as one mesh, shaded once so it needs no lights. */
export function buildings(geo: Geo, patch: Patch, radius: number): THREE.Mesh | null {
  if (patch.z < 14) return null;
  const n = 2 ** patch.z, size = (EARTH * geo.cos) / n, pos: number[] = [], col: number[] = [], roof = new THREE.Color('#1b3f80'), wall = new THREE.Color('#12305f'), c = new THREE.Color();
  const push = (p: number[], shade: THREE.Color) => { pos.push(...p); for (let i = 0; i < p.length; i += 3) col.push(shade.r, shade.g, shade.b); };
  for (const t of patch.tiles) {
    const l = t.vt.layers.building;
    if (!l) continue;
    for (let i = 0; i < l.length && pos.length < 9e6; i++) {
      const f = l.feature(i), e = f.extent, p = f.properties;
      if (f.type !== 3 || p.hide_3d) continue;
      const tall = Math.min(Number(p.render_height) || 6, 420) * geo.s, foot = (Number(p.render_min_height) || 0) * geo.s;
      for (const poly of polygons(f)) {
        const q = poly[0][0];
        // Tiles overlap a little; a building belongs to the tile holding its first corner.
        if (q.x < 0 || q.y < 0 || q.x >= e || q.y >= e) continue;
        const at = (v: { x: number; y: number }) => new THREE.Vector2(((t.x + v.x / e) - geo.mx * n) * size * geo.s, ((t.y + v.y / e) - geo.my * n) * size * geo.s);
        const rings = poly.map((r) => { const o = r.map(at); if (o.length > 1 && o[0].distanceToSquared(o.at(-1)!) < 1e-12) o.pop(); return o; }).filter((r) => r.length > 2);
        if (!rings.length || rings[0][0].length() > radius * geo.s) continue;
        const flat = rings.flat();
        // The city sinks into the ground towards the edge instead of stopping at a line.
        const near = Math.min(1, Math.max(0, (1 - rings[0][0].length() / (radius * geo.s)) * 3)), top = tall * near, base = foot * near;
        for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) push([flat[a].x, top, flat[a].y, flat[b].x, top, flat[b].y, flat[d].x, top, flat[d].y], roof);
        for (const r of rings) for (let j = 0; j < r.length; j++) {
          const a = r[j], b = r[(j + 1) % r.length], ang = Math.atan2(b.y - a.y, b.x - a.x);
          c.copy(wall).multiplyScalar(0.72 + 0.5 * Math.abs(Math.sin(ang - 0.6)));
          push([a.x, base, a.y, b.x, base, b.y, b.x, top, b.y, a.x, base, a.y, b.x, top, b.y, a.x, top, a.y], c);
        }
      }
    }
  }
  if (!pos.length) return null;
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}
function polygons(f: VectorTileFeature) {
  const out: { x: number; y: number }[][][] = [];
  let sign = 0;
  for (const ring of f.loadGeometry()) {
    let a = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j].x - ring[i].x) * (ring[i].y + ring[j].y);
    if (!a) continue;
    sign ||= Math.sign(a);
    if (Math.sign(a) === sign) out.push([ring]); else out.at(-1)?.push(ring);
  }
  return out;
}
