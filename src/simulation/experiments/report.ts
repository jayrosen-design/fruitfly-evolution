import { bootstrapCI, mean, sd, signFlipTest } from '../analytics/stats';
import { EXPERIMENTS, type Replicate } from './levels';

export type Verdict = 'supported' | 'not supported' | 'too few replicates';

export interface Report {
  id: string;
  seeds: number[];
  replicates: Replicate[];
  meanA: number;
  meanB: number;
  difference: number;
  ci: [number, number];
  p: number;
  /** Mean paired difference over its standard deviation. */
  effectSize: number;
  verdict: Verdict;
  notes: Record<string, number>;
}

export const ALPHA = 0.05;
export const MIN_REPLICATES = 6;

/** Each world is one observation. Agents inside a world influence each other, so they are never counted separately. */
export function summarise(id: string, seeds: number[], replicates: Replicate[]): Report {
  const e = EXPERIMENTS.find((q) => q.id === id)!;
  const diffs = replicates.map((r) => r.a - r.b);
  const difference = mean(diffs);
  const p = signFlipTest(diffs);
  const s = sd(diffs);
  const names = Object.keys(replicates[0]?.notes ?? {});
  return {
    id,
    seeds,
    replicates,
    meanA: mean(replicates.map((r) => r.a)),
    meanB: mean(replicates.map((r) => r.b)),
    difference,
    ci: bootstrapCI(diffs),
    p,
    effectSize: s ? difference / s : 0,
    verdict:
      replicates.length < MIN_REPLICATES
        ? 'too few replicates'
        : p < ALPHA && difference >= e.minEffect
          ? 'supported'
          : 'not supported',
    notes: Object.fromEntries(names.map((n) => [n, mean(replicates.map((r) => r.notes?.[n] ?? 0))])),
  };
}
