import type { Population } from '../agents/population';

export const HASH_CELL = 2.5;

/** Uniform grid of agent rows, rebuilt every tick. */
export class SpatialHash {
  readonly nx: number;
  readonly nz: number;
  private readonly head: Int32Array;
  private readonly next: Int32Array;
  /** Squared distances of the rows in `out`, while a search runs. */
  private readonly gap: Float64Array;

  constructor(
    readonly width: number,
    readonly depth: number,
    cap: number,
  ) {
    this.nx = Math.ceil(width / HASH_CELL);
    this.nz = Math.ceil(depth / HASH_CELL);
    this.head = new Int32Array(this.nx * this.nz);
    this.next = new Int32Array(cap);
    this.gap = new Float64Array(cap);
  }

  private index(v: number, half: number, n: number): number {
    return Math.min(n - 1, Math.max(0, Math.floor((v + half) / HASH_CELL)));
  }

  rebuild(p: Population): void {
    this.head.fill(-1);
    for (let n = p.count - 1; n >= 0; n--) {
      const i = p.rows[n];
      const c =
        this.index(p.z[i], this.depth / 2, this.nz) * this.nx + this.index(p.x[i], this.width / 2, this.nx);
      this.next[i] = this.head[c];
      this.head[c] = i;
    }
  }

  /**
   * Rows within `r` of a point, written to `out`. Returns how many. When there are more than `out` holds, the nearest
   * are kept: keeping the first ones found would make a crowd hide whoever stands on one side of it.
   */
  near(p: Population, x: number, z: number, r: number, out: Int32Array): number {
    const i0 = this.index(x - r, this.width / 2, this.nx);
    const i1 = this.index(x + r, this.width / 2, this.nx);
    const j0 = this.index(z - r, this.depth / 2, this.nz);
    const j1 = this.index(z + r, this.depth / 2, this.nz);
    const { gap } = this;
    const room = out.length;
    let n = 0;
    let last = 0;
    const farthest = () => {
      let f = 0;
      for (let k = 1; k < room; k++) if (gap[k] > gap[f]) f = k;
      return f;
    };
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        for (let q = this.head[j * this.nx + i]; q >= 0; q = this.next[q]) {
          const dx = p.x[q] - x;
          const dz = p.z[q] - z;
          const d = dx * dx + dz * dz;
          if (d > r * r) continue;
          if (n < room) {
            gap[n] = d;
            out[n++] = q;
            if (n === room) last = farthest();
          } else if (d < gap[last]) {
            gap[last] = d;
            out[last] = q;
            last = farthest();
          }
        }
      }
    }
    return n;
  }
}
