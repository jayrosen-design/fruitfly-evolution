import type { SimConfig } from '../config';
import { Rng } from '../rng';

export interface Landmark {
  kind: 'rock' | 'mushroom' | 'log';
  x: number;
  z: number;
  r: number;
  h: number;
  turn: number;
  tint: number;
}

export const CELL = 0.25;
/** Communication platform: a 3 x 3 grid of tiles. */
export const PLATFORM = { half: 2.7, pitch: 1.6, tile: 0.62, height: 0.55 };

function valueNoise(seed: number) {
  const hash = (i: number, j: number) => {
    let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const s = (t: number) => t * t * (3 - 2 * t);
  return (x: number, z: number) => {
    const i = Math.floor(x);
    const j = Math.floor(z);
    const u = s(x - i);
    const v = s(z - j);
    const a = hash(i, j) * (1 - u) + hash(i + 1, j) * u;
    const b = hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u;
    return a * (1 - v) + b * v;
  };
}

/** Ground height, sampled on a grid shared by the physics and the renderer. */
export class Terrain {
  readonly nx: number;
  readonly nz: number;
  readonly base: Float32Array;
  /** Base plus rocks, mushrooms, platform and the fruit currently present. */
  readonly surface: Float32Array;
  readonly landmarks: Landmark[] = [];
  readonly platform: { x: number; z: number; y: number };
  private readonly fixed: Float32Array;

  constructor(readonly cfg: SimConfig) {
    const { width: w, depth: d } = cfg;
    this.nx = Math.round(w / CELL) + 1;
    this.nz = Math.round(d / CELL) + 1;
    this.base = new Float32Array(this.nx * this.nz);
    this.surface = new Float32Array(this.nx * this.nz);
    this.platform = { x: 0, z: d * 0.2, y: 0 };
    const rng = new Rng(cfg.seed ^ 0x51ab);
    const noise = valueNoise(cfg.seed & 0xffff);
    if (cfg.landscape) {
      const place = (kind: Landmark['kind'], count: number, r0: number, r1: number, k: number) => {
        for (let i = 0; i < count; i++) {
          for (let tries = 0; tries < 30; tries++) {
            const r = rng.range(r0, r1);
            const x = rng.range(-w / 2 + r + 0.6, w / 2 - r - 0.6);
            const z = rng.range(-d / 2 + r + 0.6, d / 2 - r - 0.6);
            const clear =
              Math.hypot(x - this.platform.x, z - this.platform.z) > r + PLATFORM.half * 1.5 + 0.6 &&
              this.landmarks.every((o) => Math.hypot(x - o.x, z - o.z) > r + o.r + 0.5);
            if (!clear) continue;
            this.landmarks.push({
              kind,
              x,
              z,
              r,
              h: r * k * rng.range(0.85, 1.2),
              turn: rng.next() * 6.283,
              tint: rng.next(),
            });
            break;
          }
        }
      };
      const area = (w * d) / 1040;
      place('rock', Math.round(7 * area), 0.8, 2.5, 0.75);
      place('mushroom', Math.round(8 * area), 0.6, 1.3, 1.9);
      place('log', Math.round(2 * area), 1.6, 2.2, 0.55);
    }
    for (let j = 0; j < this.nz; j++) {
      for (let i = 0; i < this.nx; i++) {
        const x = i * CELL - w / 2;
        const z = j * CELL - d / 2;
        let y = 0;
        if (cfg.landscape) {
          const edge = Math.max(Math.abs(x) / (w / 2), Math.abs(z) / (d / 2));
          y = 1.7 * noise(x * 0.13 + 9, z * 0.13 + 4) + 0.35 * noise(x * 0.55, z * 0.55) + 0.9 * edge ** 4;
        }
        this.base[j * this.nx + i] = y;
      }
    }
    const p = this.platform;
    p.y = this.sample(this.base, p.x, p.z) + PLATFORM.height;
    this.fixed = this.base.slice();
    this.landmarks.forEach((o) => {
      if (o.kind !== 'mushroom') this.dome(this.fixed, o.x, o.z, o.r, o.h);
      else this.dome(this.fixed, o.x, o.z, o.r, o.h * 0.35, o.h * 0.72);
    });
    if (cfg.platform)
      this.each(p.x, p.z, PLATFORM.half * 1.42, (k, x, z) => {
        const m = Math.max(Math.abs(x - p.x), Math.abs(z - p.z));
        if (m <= PLATFORM.half) this.fixed[k] = Math.max(this.fixed[k], p.y);
      });
    this.surface.set(this.fixed);
  }

  private each(x: number, z: number, r: number, fn: (k: number, x: number, z: number) => void): void {
    const { width: w, depth: d } = this.cfg;
    const i0 = Math.max(0, Math.floor((x - r + w / 2) / CELL));
    const i1 = Math.min(this.nx - 1, Math.ceil((x + r + w / 2) / CELL));
    const j0 = Math.max(0, Math.floor((z - r + d / 2) / CELL));
    const j1 = Math.min(this.nz - 1, Math.ceil((z + r + d / 2) / CELL));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) fn(j * this.nx + i, i * CELL - w / 2, j * CELL - d / 2);
  }

  /** Raise a rounded mound of height `h`, standing `lift` above the ground at its centre. */
  private dome(grid: Float32Array, x: number, z: number, r: number, h: number, lift = 0): void {
    const y0 = this.sample(this.base, x, z) + lift;
    this.each(x, z, r, (k, px, pz) => {
      const q = 1 - ((px - x) ** 2 + (pz - z) ** 2) / (r * r);
      if (q > 0) grid[k] = Math.max(grid[k], y0 + h * Math.sqrt(q));
    });
  }

  rebuild(fruit: { x: number; z: number; r: number }[]): void {
    this.surface.set(this.fixed);
    fruit.forEach((f) => this.dome(this.surface, f.x, f.z, f.r, f.r * 1.7));
  }

  sample(grid: Float32Array, x: number, z: number): number {
    const fx = Math.min(this.nx - 1.001, Math.max(0, (x + this.cfg.width / 2) / CELL));
    const fz = Math.min(this.nz - 1.001, Math.max(0, (z + this.cfg.depth / 2) / CELL));
    const i = fx | 0;
    const j = fz | 0;
    const u = fx - i;
    const v = fz - j;
    const k = j * this.nx + i;
    return (
      (grid[k] * (1 - u) + grid[k + 1] * u) * (1 - v) +
      (grid[k + this.nx] * (1 - u) + grid[k + this.nx + 1] * u) * v
    );
  }

  height(x: number, z: number): number {
    return this.sample(this.surface, x, z);
  }

  tilePosition(i: number): [number, number] {
    return [
      this.platform.x + ((i % 3) - 1) * PLATFORM.pitch,
      this.platform.z + (Math.floor(i / 3) - 1) * PLATFORM.pitch,
    ];
  }

  /** Tile under a point, or -1. */
  tileAt(x: number, z: number): number {
    if (!this.cfg.platform) return -1;
    const c = Math.round((x - this.platform.x) / PLATFORM.pitch);
    const r = Math.round((z - this.platform.z) / PLATFORM.pitch);
    if (Math.abs(c) > 1 || Math.abs(r) > 1) return -1;
    const [tx, tz] = this.tilePosition((r + 1) * 3 + c + 1);
    return Math.abs(x - tx) <= PLATFORM.tile && Math.abs(z - tz) <= PLATFORM.tile ? (r + 1) * 3 + c + 1 : -1;
  }
}
