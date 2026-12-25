import { Rng } from '../rng';

export const mean = (a: readonly number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);

export function sd(a: readonly number[]): number {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1));
}

/**
 * Sign-flip permutation test on paired differences, one-sided for "greater than zero". All sign patterns are tried
 * for up to 14 pairs, otherwise 20,000 random ones. The +1 terms keep p above zero in the sampled case.
 */
export function signFlipTest(diffs: readonly number[], seed = 7): number {
  const n = diffs.length;
  if (!n) return 1;
  const observed = diffs.reduce((s, v) => s + v, 0);
  const eps = 1e-12;
  if (n <= 14) {
    let hits = 0;
    const total = 2 ** n;
    for (let m = 0; m < total; m++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += (m >> k) & 1 ? -diffs[k] : diffs[k];
      if (s >= observed - eps) hits++;
    }
    return hits / total;
  }
  const rng = new Rng(seed);
  let hits = 0;
  const total = 20000;
  for (let m = 0; m < total; m++) {
    let s = 0;
    for (let k = 0; k < n; k++) s += rng.next() < 0.5 ? -diffs[k] : diffs[k];
    if (s >= observed - eps) hits++;
  }
  return (hits + 1) / (total + 1);
}

export const SHUFFLES = 2000;

/** Permutation p for "group a has a higher mean than group b". */
export function shuffleTest(a: number[], b: number[], rng: Rng): number {
  const all = [...a, ...b];
  const observed = mean(a) - mean(b);
  const total = all.reduce((s, v) => s + v, 0);
  let hits = 0;
  for (let k = 0; k < SHUFFLES; k++) {
    let s = 0;
    for (let n = 0; n < a.length; n++) {
      const j = n + rng.int(all.length - n);
      [all[n], all[j]] = [all[j], all[n]];
      s += all[n];
    }
    if (s / a.length - (total - s) / b.length >= observed - 1e-12) hits++;
  }
  return (hits + 1) / (SHUFFLES + 1);
}

/** Percentile bootstrap interval for a mean. */
export function bootstrapCI(a: readonly number[], level = 0.95, seed = 11): [number, number] {
  if (a.length < 2) return [mean(a), mean(a)];
  const rng = new Rng(seed);
  const means = Array.from({ length: 4000 }, () => {
    let s = 0;
    for (let k = 0; k < a.length; k++) s += a[rng.int(a.length)];
    return s / a.length;
  }).sort((x, y) => x - y);
  const cut = (1 - level) / 2;
  return [means[Math.floor(cut * 4000)], means[Math.floor((1 - cut) * 4000) - 1]];
}

/** Wilson score interval for a proportion. */
export function wilson(hits: number, n: number, z = 1.96): [number, number] {
  if (!n) return [0, 1];
  const p = hits / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const h = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - h) / d), Math.min(1, (c + h) / d)];
}

export function entropy(counts: readonly number[]): number {
  const n = counts.reduce((s, v) => s + v, 0);
  return n ? counts.reduce((s, v) => (v ? s - (v / n) * Math.log2(v / n) : s), 0) : 0;
}

/** Mutual information of a contingency table in bits, with the Miller-Madow correction for small samples. */
export function mutualInformation(table: readonly (readonly number[])[]): number {
  const n = table.reduce((s, r) => s + r.reduce((t, v) => t + v, 0), 0);
  if (!n) return 0;
  const rows = table.map((r) => r.reduce((t, v) => t + v, 0));
  const cols = table[0].map((_, c) => table.reduce((t, r) => t + r[c], 0));
  const cells = table.flat();
  const used = (a: readonly number[]) => a.filter((v) => v > 0).length;
  const bias = (used(cells) - used(rows) - used(cols) + 1) / (2 * n * Math.LN2);
  return Math.max(0, entropy(rows) + entropy(cols) - entropy(cells) - bias);
}

/** Jensen-Shannon divergence between two count vectors, 0 (same) to 1 (disjoint). */
export function jsDivergence(a: readonly number[], b: readonly number[]): number {
  const na = a.reduce((s, v) => s + v, 0);
  const nb = b.reduce((s, v) => s + v, 0);
  if (!na || !nb) return 0;
  let d = 0;
  a.forEach((v, k) => {
    const p = v / na;
    const q = b[k] / nb;
    const m = (p + q) / 2;
    if (p) d += 0.5 * p * Math.log2(p / m);
    if (q) d += 0.5 * q * Math.log2(q / m);
  });
  return d;
}
