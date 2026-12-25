import type { BarrierKind } from '../config';

/** Channel 0 is fruit odour. Channels 1 to 3 are deposited by agents and have no built-in meaning. */
export const CHANNELS = 4;
export const FIELD_CELL = 1;
const DIFFUSION = [1.9, 0.9, 0.9, 0.9];
const DECAY = [0.03, 0.12, 0.12, 0.12];

/** Chemical concentrations that diffuse, decay and cannot cross the terrarium walls. */
export class ChemicalFields {
  readonly nx: number;
  readonly nz: number;
  readonly data: Float32Array;
  private readonly next: Float32Array;

  constructor(
    readonly width: number,
    readonly depth: number,
  ) {
    this.nx = Math.round(width / FIELD_CELL);
    this.nz = Math.round(depth / FIELD_CELL);
    this.data = new Float32Array(this.nx * this.nz * CHANNELS);
    this.next = new Float32Array(this.nx * this.nz);
  }

  private cell(x: number, z: number): number {
    const i = Math.min(this.nx - 1, Math.max(0, Math.floor((x + this.width / 2) / FIELD_CELL)));
    const j = Math.min(this.nz - 1, Math.max(0, Math.floor((z + this.depth / 2) / FIELD_CELL)));
    return j * this.nx + i;
  }

  add(channel: number, x: number, z: number, amount: number): void {
    this.data[channel * this.nx * this.nz + this.cell(x, z)] += amount;
  }

  step(dt: number, barrier: BarrierKind): void {
    const { nx, nz, data, next } = this;
    const n = nx * nz;
    const wall = barrier === 'none' ? -1 : nx >> 1;
    for (let c = 0; c < CHANNELS; c++) {
      const o = c * n;
      const a = (DIFFUSION[c] * dt) / (FIELD_CELL * FIELD_CELL);
      const keep = 1 - DECAY[c] * dt;
      for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
          const k = j * nx + i;
          const v = data[o + k];
          const l = i > 0 && i !== wall ? data[o + k - 1] : v;
          const r = i < nx - 1 && i + 1 !== wall ? data[o + k + 1] : v;
          const u = j > 0 ? data[o + k - nx] : v;
          const d = j < nz - 1 ? data[o + k + nx] : v;
          next[k] = (v + a * (l + r + u + d - 4 * v)) * keep;
        }
      }
      data.set(next, o);
    }
  }

  /** Writes [concentration, d/dx, d/dz] into `out`, interpolated between cell centres. */
  probe(channel: number, x: number, z: number, out: Float32Array): void {
    const { nx, nz, data } = this;
    const fx = Math.min(nx - 1.001, Math.max(0, (x + this.width / 2) / FIELD_CELL - 0.5));
    const fz = Math.min(nz - 1.001, Math.max(0, (z + this.depth / 2) / FIELD_CELL - 0.5));
    const i = fx | 0;
    const j = fz | 0;
    const u = fx - i;
    const v = fz - j;
    const k = channel * nx * nz + j * nx + i;
    const a = data[k];
    const b = data[k + 1];
    const c = data[k + nx];
    const d = data[k + nx + 1];
    out[0] = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
    out[1] = ((b - a) * (1 - v) + (d - c) * v) / FIELD_CELL;
    out[2] = ((c - a) * (1 - u) + (d - b) * u) / FIELD_CELL;
  }
}
