import { writeFileSync } from 'node:fs';
import { bootstrapCI, mean, sd, signFlipTest } from '../src/simulation/analytics/stats';
import { runExchange, runPlaces } from '../src/simulation/experiments/brains';
import { ALPHA } from '../src/simulation/experiments/report';
import { option, pool } from './pool';

/**
 * Do two changes to the brain make possible what levels 11 and 12 could not show? Each switch on against off.
 *   npm run brains -- [--seeds 14] [--from 1] [--out docs/brains.json]
 */
const TESTS = {
  // The smallest difference that counts was fixed before the reported run.
  placeCues: {
    measure: 'first visits to the side the light stood for, minus the other side',
    minEffect: 0.1,
  },
  attentiveSignals: {
    measure: 'presses a minute on a tile under the light that pays, minus the other',
    minEffect: 1,
  },
};
type Test = keyof typeof TESTS;

interface Score {
  score: number;
  notes: Record<string, number>;
}

const from = Number(option('from', '1'));
const seeds = Array.from({ length: Number(option('seeds', '14')) }, (_, k) => from + k);
const names = Object.keys(TESTS) as Test[];
const got = await pool<Score>(
  import.meta.url,
  names.flatMap((n) => [`${n} on`, `${n} off`]),
  seeds,
  (condition, seed): Score => {
    const [test, state] = condition.split(' ');
    const cfg = { [test]: state === 'on' };
    if (test === 'placeCues') {
      const { right, know } = runPlaces(seed, cfg);
      return { score: right, notes: { 'remember both sides': know } };
    }
    const { yes, no, paid } = runExchange(seed, cfg);
    return {
      score: yes - no,
      notes: { 'presses under the light that pays': yes, 'paid presses each': paid },
    };
  },
);

const f = (v: number) => v.toFixed(3);
const rows = names.map((test) => {
  const [on, off] = ['on', 'off'].map((s) => got.get(`${test} ${s}`)!);
  const diffs = on.map((r, k) => r.score - off[k].score);
  const [difference, s, p] = [mean(diffs), sd(diffs), signFlipTest(diffs)];
  const row = {
    test,
    ...TESTS[test],
    on: mean(on.map((r) => r.score)),
    off: mean(off.map((r) => r.score)),
    difference,
    ci: bootstrapCI(diffs),
    p,
    effectSize: s ? difference / s : 0,
    verdict: p < ALPHA && difference >= TESTS[test].minEffect ? 'supported' : 'not supported',
    notes: Object.fromEntries(Object.keys(on[0].notes).map((k) => [k, mean(on.map((r) => r.notes[k]))])),
    worlds: { on, off },
  };
  console.log(
    `${test.padEnd(17)} on ${f(row.on)}  off ${f(row.off)}  difference ${f(difference)} [${row.ci.map(f).join(', ')}]  p ${p.toFixed(4)}  ${row.verdict}  ${JSON.stringify(row.notes)}`,
  );
  return row;
});
if (option('out', ''))
  writeFileSync(option('out', ''), `${JSON.stringify({ seeds: [seeds[0], seeds.at(-1)], rows }, null, 1)}\n`);
