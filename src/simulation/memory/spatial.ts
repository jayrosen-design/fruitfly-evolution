import { hypot } from '../hypot';
import type { Population } from '../agents/population';
import { G, NG } from '../evolution/genome';
import type { Rng } from '../rng';

/** How long a place stays in mind after something linked to it was seen, in seconds. */
const IN_MIND = 10;
/** Marks a goal that is a remembered place and not a thing in view. */
const PLACE_GOAL = 9e6;

/** Two remembered feeding places with imprecise coordinates, standing in for path integration back to food. */
export function rememberPlace(p: Population, i: number, amount: number, onset: number, rng: Rng): void {
  const o = i * 6;
  const x = p.x[i];
  const z = p.z[i];
  let slot = p.places[o + 2] <= p.places[o + 5] ? 0 : 3;
  for (let s = 0; s < 6; s += 3)
    if (p.places[o + s + 2] > 0.01 && hypot(p.places[o + s] - x, p.places[o + s + 1] - z) < 3) slot = s;
  const known =
    p.places[o + slot + 2] > 0.01 && hypot(p.places[o + slot] - x, p.places[o + slot + 1] - z) < 3;
  if (!known) {
    p.places[o + slot] = x + rng.normal() * 0.6;
    p.places[o + slot + 1] = z + rng.normal() * 0.6;
    p.places[o + slot + 2] = 0.05;
  }
  const { K } = p;
  if (p.placeLink.length) {
    const l = (i * 2 + slot / 3) * K;
    for (let c = 0; c < K; c++) {
      if (!known) p.placeLink[l + c] = 0;
      // A meal without the cue weakens the link, so what counts is how reliably the cue comes before the food.
      p.placeLink[l + c] += Math.min(1, amount * onset) * (p.trace[i * K + c] - p.placeLink[l + c]);
    }
  }
  p.places[o + slot + 2] = Math.min(1, p.places[o + slot + 2] + amount * 0.15);
}

/** Something is looked at. Each place it is linked to comes to mind, and stays there for a while. */
export function evokePlaces(p: Population, i: number, elapsed: number): void {
  const keep = Math.exp(-elapsed / IN_MIND);
  const o = i * 2;
  let more = 0;
  for (let n = 0; n < p.k; n++) {
    const c = p.active[i * p.k + n];
    more += (p.placeLink[o * p.K + c] - p.placeLink[(o + 1) * p.K + c]) / p.k;
  }
  // The places compete, so that things seen at both, such as other agents, bring neither to mind.
  const clear = Math.min(1, Math.max(0, 5 * (Math.abs(more) - 0.1)));
  p.placeCue[o] = Math.max(p.placeCue[o] * keep, more > 0 ? clear : 0);
  p.placeCue[o + 1] = Math.max(p.placeCue[o + 1] * keep, more < 0 ? clear : 0);
}

/** A place in mind competes to become the goal in the same way as a thing in view. */
export function headForPlace(p: Population, i: number, appetite: number): void {
  const pull = (q: number) => p.places[i * 6 + q * 3 + 2] * p.placeCue[i * 2 + q];
  const q = pull(0) >= pull(1) ? 0 : 1;
  const u = Math.min(1.6, p.genes[i * NG + G.valueGain] * pull(q) * appetite);
  if (u <= Math.abs(p.goalU[i]) && p.goalRef[i] !== PLACE_GOAL + q) return;
  p.goalU[i] = u;
  p.goalX[i] = p.places[i * 6 + q * 3];
  p.goalZ[i] = p.places[i * 6 + q * 3 + 1];
  p.goalRef[i] = PLACE_GOAL + q;
}

/** Bearing to the best remembered place, scaled by strength, hunger and distance. Visiting it unrewarded weakens it. */
export function recallPlace(
  p: Population,
  i: number,
  x: number,
  z: number,
  c: number,
  s: number,
  hunger: number,
  out: Float32Array,
  at: number,
): void {
  const o = i * 6;
  out[at] = 0;
  out[at + 1] = 0;
  let best = 0;
  for (let q = 0; q < 6; q += 3) {
    const dx = p.places[o + q] - x;
    const dz = p.places[o + q + 1] - z;
    const d = hypot(dx, dz) + 1e-3;
    // Nearly gone after ten seconds. A place that something stands for is given up more slowly.
    if (d < 1.5 && p.reward[i] <= 0) p.places[o + q + 2] *= p.placeLink.length ? 0.998 : 0.985;
    p.places[o + q + 2] *= 1 - 0.1 / (p.genes[i * NG + G.memoryTau] * 1.5);
    const w = (p.places[o + q + 2] * hunger) / (1 + d / 12);
    if (w <= best) continue;
    best = w;
    out[at] = (w * (-s * dx + c * dz)) / d;
    out[at + 1] = (w * (c * dx + s * dz)) / d;
  }
}
