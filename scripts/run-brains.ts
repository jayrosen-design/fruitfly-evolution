import { writeFileSync } from 'node:fs';
import { bootstrapCI, mean, sd, signFlipTest } from '../src/simulation/analytics/stats';
import { runDistant, runExchange, runPlaces } from '../src/simulation/experiments/brains';
import { ALPHA } from '../src/simulation/experiments/report';
import { option, pool } from './pool';

/**
 * Do two changes to the brain make possible what levels 11 and 12 could not show? Each switch on against off.
 *   npm run brains -- [--seeds 14] [--from 1] [--only placeCues,attentiveSignals] [--out docs/brains.json]
 *
 * And do levels 11 and 12 work with better teaching?  --only distant,oneTile --out docs/taught.json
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
  // Here "on" is the light that announced the food, and "off" the one that had nothing to do with it.
  distant: {
    measure: 'visits to the distant place caused by the light, with `placeCues`',
    minEffect: 0.05,
  },
  oneTile: {
    measure:
      'presses a minute on the one tile that pays, under its light, minus the other, `attentiveSignals`',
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
const names = option('only', 'placeCues,attentiveSignals').split(',') as Test[];
const got = await pool<Score>(
  import.meta.url,
  names.flatMap((n) => [`${n} on`, `${n} off`]),
  seeds,
  (condition, seed): Score => {
    const [test, state] = condition.split(' ');
    if (test === 'distant') {
      const { shown, dark, know, worth } = runDistant(seed, { placeCues: true }, state === 'on');
      return { score: shown - dark, notes: { 'with the light': shown, without: dark, know, worth } };
    }
    if (test === 'oneTile') {
      const target = [0, 2, 6, 8, 4][seed % 5];
      const { yes, no, paid } = runExchange(seed, { attentiveSignals: state === 'on' }, 150, target);
      return {
        score: yes - no,
        notes: { 'under its light': yes, 'under the other': no, 'paid presses each': paid },
      };
    }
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
const average = (scores: Score[]) =>
  Object.fromEntries(Object.keys(scores[0].notes).map((k) => [k, mean(scores.map((r) => r.notes[k]))]));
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
    notes: average(on),
    notesOff: average(off),
    worlds: { on, off },
  };
  console.log(
    `${test.padEnd(17)} on ${f(row.on)}  off ${f(row.off)}  difference ${f(difference)} [${row.ci.map(f).join(', ')}]  p ${p.toFixed(4)}  ${row.verdict}  ${JSON.stringify(row.notes)} ${JSON.stringify(row.notesOff)}`,
  );
  return row;
});
if (option('out', ''))
  writeFileSync(option('out', ''), `${JSON.stringify({ seeds: [seeds[0], seeds.at(-1)], rows }, null, 1)}\n`);
