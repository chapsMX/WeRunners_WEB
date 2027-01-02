// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/three/cityflow.ts).
// Open street data as plain lines, in the units of a scene, for maps that are made of light.
import type { Geo } from '../map/geo';
import { EARTH } from '../map/geo';
import type { Patch } from '../map/streets';

/** x and z, one after the other. */
type Line = number[];
export interface City { half: number; green: Line[][]; water: Line[][]; roads: Record<string, Line[]>; places: { name: string; kind: string; rank: number; x: number; z: number }[] }
export const ROADS = ['path', 'service', 'minor', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway'];

export function cityOf(geo: Geo, patch: Patch): City {
  const n = 2 ** patch.z, size = (EARTH * geo.cos * geo.s) / n, city: City = { half: patch.half * geo.s, green: [], water: [], roads: {}, places: [] };
  for (const t of patch.tiles) {
    const each = (name: string, fn: (p: Record<string, unknown>, lines: () => Line[], type: number) => void) => { const l = t.vt.layers[name]; if (l) for (let i = 0; i < l.length; i++) { const f = l.feature(i); fn(f.properties, () => f.loadGeometry().map((g) => g.flatMap((p) => [(t.x + p.x / f.extent - geo.mx * n) * size, (t.y + p.y / f.extent - geo.my * n) * size])), f.type); } };
    each('landcover', (p, g) => { if (/grass|wood/.test(String(p.class))) city.green.push(g()); }); each('park', (_, g, type) => { if (type === 3) city.green.push(g()); });
    each('water', (p, g) => { if (p.brunnel !== 'tunnel') city.water.push(g()); });
    each('transportation', (p, g, type) => { if (type === 2 && p.brunnel !== 'tunnel' && ROADS.includes(String(p.class))) (city.roads[String(p.class)] ??= []).push(...g()); });
    const place = (p: Record<string, unknown>, g: () => Line[]) => { const [x, z] = g()[0]; if (p.name) city.places.push({ name: String(p.name), kind: String(p.class), rank: Number(p.rank ?? 99), x, z }); };
    each('place', (p, g) => { if (/suburb|quarter|neighbourhood/.test(String(p.class))) place(p, g); }); each('poi', (p, g) => { if (p.class === 'park') place(p, g); });
  }
  return city;
}
/** The districts and parks closest to a route, for writing on the map. */
export function namesOf(city: City, X: number[], Z: number[]) {
  const seen = new Set<string>(), got: { text: string; x: number; z: number }[] = [];
  for (const { name, kind, rank, x, z } of city.places) {
    const text = name.replace(/^.*Secci[oó]n (del|de la|de) /i, '').replace(/^Colonia /i, '').replace(/ \d+ª.*$/, '').toUpperCase();
    if (!text || text.length > 22 || seen.has(text) || !(kind === 'suburb' || kind === 'neighbourhood' || (kind === 'park' && rank < 3))) continue;
    if (!X.some((v, i) => Math.hypot(v - x, Z[i] - z) < 32) || got.some((o) => Math.hypot(o.x - x, o.z - z) < 33)) continue;
    seen.add(text); got.push({ text, x, z }); if (got.length === 9) break;
  }
  return got;
}
