// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/three/geo.ts).
export const EARTH = 40075016.686;
/** Web Mercator around one point. `x` grows east, `z` grows south; 1 metre is `s` scene units. */
export class Geo {
  mx: number; my: number; cos: number; s: number;
  constructor(lat: number, lon: number, s: number) {
    this.mx = (lon + 180) / 360; this.my = (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
    this.cos = Math.cos((lat * Math.PI) / 180); this.s = s;
  }
  xz(lat: number, lon: number): [number, number] {
    const k = EARTH * this.cos * this.s;
    return [((lon + 180) / 360 - this.mx) * k, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2 - this.my) * k];
  }
}

export const wrapLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;
