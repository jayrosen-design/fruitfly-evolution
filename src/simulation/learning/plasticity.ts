import type { Population } from '../agents/population';
import { G, NG } from '../evolution/genome';

/** Mark the attended cells as eligible. Older marks fade with the inherited trace time. */
export function markEligible(p: Population, i: number, elapsed: number, strength: number): void {
  const o = i * p.K;
  const keep = Math.exp(-elapsed / p.genes[i * NG + G.traceTau]);
  for (let c = 0; c < p.K; c++) p.trace[o + c] *= keep;
  const a = i * p.k;
  for (let n = 0; n < p.k; n++) {
    const c = o + p.active[a + n];
    // A replacing trace: many distant glances never add up to one close look.
    p.trace[c] = Math.max(p.trace[c], strength);
    p.familiarity[c] += 0.1 * strength * (1 - p.familiarity[c]);
  }
}

/**
 * Three-factor rule: w += rate * eligibility * (reward - w), applied to each output synapse. It is the memory rule
 * of Fruit Fly Lingo with an eligibility trace added, so a cue seen a few seconds before the sugar is also credited.
 * Returns the mean prediction error, which is what the interface shows as dopamine.
 */
export function reinforce(p: Population, i: number, reward: number, rate: number): number {
  const o = i * p.K;
  let error = 0;
  let mass = 0;
  for (let c = 0; c < p.K; c++) {
    const e = p.trace[o + c];
    if (e < 0.02) continue;
    const d = reward - p.wShort[o + c] - p.wLong[o + c];
    error += d * e;
    mass += e;
    p.wShort[o + c] += Math.min(1, rate) * e * d;
  }
  return mass > 0 ? error / mass : reward;
}

/** Attending closely to something that does not pay erodes its value. */
export function extinguish(p: Population, i: number, rate: number): void {
  const o = i * p.K;
  const a = i * p.k;
  for (let n = 0; n < p.k; n++) {
    const c = o + p.active[a + n];
    p.wShort[c] -= rate * (p.wShort[c] + p.wLong[c]);
  }
}

/** Short-term memory decays; a part is moved to long-term memory, faster during rest. */
export function consolidate(p: Population, i: number, seconds: number, resting: boolean, span: number): void {
  const o = i * p.K;
  const g = i * NG;
  const decay = Math.exp(-seconds / (p.genes[g + G.memoryTau] * span));
  const decayLong = Math.exp(-seconds / (p.genes[g + G.memoryTau] * 12 * span));
  const forget = Math.exp(-seconds / (900 * span));
  const move = Math.min(0.5, p.genes[g + G.consolidation] * seconds * (resting ? 4 : 1));
  for (let c = o; c < o + p.K; c++) {
    const m = p.wShort[c] * move;
    p.wLong[c] = p.wLong[c] * decayLong + m;
    p.wShort[c] = (p.wShort[c] - m) * decay;
    p.familiarity[c] *= forget;
  }
}
