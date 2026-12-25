import type { Population } from '../agents/population';
import { NF } from '../senses/features';
import { Rng } from '../rng';

const CLAWS = 5;

/**
 * Sparse expansion layer. Each Kenyon cell samples a few feature channels at random, and inhibition leaves only the
 * most excited few active. One random wiring is shared by a whole world so that memories can be compared between
 * agents; in a real fly the wiring differs between individuals.
 */
export class KenyonLayer {
  readonly from: Uint8Array;
  readonly weight: Float32Array;
  private readonly drive: Float32Array;

  constructor(
    readonly K: number,
    readonly k: number,
    seed: number,
  ) {
    const rng = new Rng(seed ^ 0x7a3c);
    this.from = new Uint8Array(K * CLAWS);
    this.weight = new Float32Array(K * CLAWS);
    this.drive = new Float32Array(K);
    for (let c = 0; c < K * CLAWS; c++) {
      this.from[c] = rng.int(NF);
      this.weight[c] = rng.range(0.6, 1.4);
    }
  }

  /** Writes the indices of the `k` most excited cells to `out` at `offset`. */
  encode(features: Float32Array, out: Uint8Array, offset: number): void {
    const { K, k, from, weight, drive } = this;
    for (let c = 0, q = 0; c < K; c++) {
      let s = 0;
      for (let j = 0; j < CLAWS; j++, q++) s += weight[q] * features[from[q]];
      drive[c] = s;
    }
    for (let n = 0; n < k; n++) {
      let best = 0;
      for (let c = 1; c < K; c++) if (drive[c] > drive[best]) best = c;
      out[offset + n] = best;
      drive[best] = -1;
    }
  }
}

/** Learned value carried by the active cells: the mean of their output synapses, about -1 to 1. */
export function readValue(p: Population, i: number, active: Uint8Array, offset: number): number {
  const o = i * p.K;
  let s = 0;
  for (let n = 0; n < p.k; n++) s += p.wShort[o + active[offset + n]] + p.wLong[o + active[offset + n]];
  return s / p.k;
}

export function readNovelty(p: Population, i: number, active: Uint8Array, offset: number): number {
  const o = i * p.K;
  let s = 0;
  for (let n = 0; n < p.k; n++) s += p.familiarity[o + active[offset + n]];
  return 1 - s / p.k;
}
