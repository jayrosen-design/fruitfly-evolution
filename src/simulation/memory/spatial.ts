import { hypot } from '../hypot';
import type { Population } from '../agents/population';
import { G, NG } from '../evolution/genome';
import type { Rng } from '../rng';

/** Two remembered feeding places with imprecise coordinates, standing in for path integration back to food. */
export function rememberPlace(p: Population, i: number, amount: number, rng: Rng): void {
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
  p.places[o + slot + 2] = Math.min(1, p.places[o + slot + 2] + amount * 0.15);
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
    if (d < 1.5 && p.reward[i] <= 0) p.places[o + q + 2] *= 0.985;
    p.places[o + q + 2] *= 1 - 0.1 / (p.genes[i * NG + G.memoryTau] * 1.5);
    const w = (p.places[o + q + 2] * hunger) / (1 + d / 12);
    if (w <= best) continue;
    best = w;
    out[at] = (w * (-s * dx + c * dz)) / d;
    out[at + 1] = (w * (c * dx + s * dz)) / d;
  }
}
