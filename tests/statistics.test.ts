import { describe, expect, it } from 'vitest';
import {
  bootstrapCI,
  entropy,
  jsDivergence,
  mutualInformation,
  shuffleTest,
  signFlipTest,
  wilson,
} from '../src/simulation/analytics/stats';
import { summarise } from '../src/simulation/experiments/report';
import { Rng } from '../src/simulation/rng';

const normal = (r: Rng) => Math.sqrt(-2 * Math.log(1 - r.next())) * Math.cos(2 * Math.PI * r.next());

describe('statistics', () => {
  it('has exact sign-flip values that can be worked out by hand', () => {
    expect(signFlipTest([1, 1, 1, 1, 1])).toBeCloseTo(1 / 32, 12);
    expect(signFlipTest([1, 2, -3])).toBeCloseTo(5 / 8, 12);
    expect(signFlipTest([0, 0, 0])).toBe(1);
  });

  it.each([
    ['sign-flip', (r: Rng) => signFlipTest(Array.from({ length: 10 }, () => normal(r)))],
    [
      'shuffle',
      (r: Rng) =>
        shuffleTest(
          Array.from({ length: 8 }, () => normal(r)),
          Array.from({ length: 8 }, () => normal(r)),
          r,
        ),
    ],
  ])('raises a false alarm about one time in twenty when nothing is there: %s', (_, test) => {
    const r = new Rng(5);
    let alarms = 0;
    for (let n = 0; n < 1000; n++) if (test(r) < 0.05) alarms++;
    expect(alarms / 1000).toBeGreaterThan(0.028);
    expect(alarms / 1000).toBeLessThan(0.072);
  });

  it('finds a real difference', () => {
    const r = new Rng(9);
    expect(
      shuffleTest(
        Array.from({ length: 12 }, () => 2 + normal(r)),
        Array.from({ length: 12 }, () => normal(r)),
        r,
      ),
    ).toBeLessThan(0.01);
  });

  it('measures information in bits', () => {
    expect(entropy([5, 5, 5, 5])).toBeCloseTo(2);
    expect(jsDivergence([1, 0], [0, 1])).toBeCloseTo(1);
    expect(jsDivergence([3, 5], [6, 10])).toBeCloseTo(0);
    expect(
      mutualInformation([
        [50, 0],
        [0, 50],
      ]),
    ).toBeGreaterThan(0.95);
    expect(
      Math.abs(
        mutualInformation([
          [25, 25],
          [25, 25],
        ]),
      ),
    ).toBeLessThan(0.02);
  });

  it('gives intervals that contain the estimate', () => {
    const [lo, hi] = bootstrapCI([1, 2, 3, 4, 5, 6]);
    expect(lo).toBeLessThan(3.5);
    expect(hi).toBeGreaterThan(3.5);
    const [a, b] = wilson(0, 20);
    expect(a).toBe(0);
    expect(b).toBeGreaterThan(0.1);
  });

  it('gives no verdict on fewer than six worlds, however clear they look', () => {
    const rows = Array.from({ length: 5 }, () => ({ a: 1, b: 0 }));
    expect(summarise('association', [1, 2, 3, 4, 5], rows).verdict).toBe('too few replicates');
    expect(summarise('association', [1, 2, 3, 4, 5, 6], [...rows, { a: 1, b: 0 }]).verdict).toBe('supported');
  });
});
