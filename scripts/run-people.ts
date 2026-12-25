import { writeFileSync } from 'node:fs';
import { bootstrapCI, mean, sd, signFlipTest } from '../src/simulation/analytics/stats';
import type { Replicate } from '../src/simulation/experiments/levels';
import { runPeople, type Tell, TELLS } from '../src/simulation/experiments/people';
import { ALPHA } from '../src/simulation/experiments/report';
import { option, pool } from './pool';

/** Smallest difference that counts, as in level 6, fixed before the reported run. */
const MIN_EFFECT = 0.1;

/**
 * Do agents tell a reliable human from an unreliable one, and by what?
 *   npm run people -- [--seeds 14] [--from 1] [--only light,place] [--out docs/people.json]
 */
const names = option('only', TELLS.join(',')).split(',');
const from = Number(option('from', '1'));
const seeds = Array.from({ length: Number(option('seeds', '14')) }, (_, k) => from + k);
const got = await pool<Replicate>(import.meta.url, names, seeds, (tell, seed) =>
  runPeople(seed, tell as Tell),
);

const f = (v: number) => v.toFixed(3).padStart(6);
const rows = [...got].map(([tell, worlds]) => {
  const diffs = worlds.map((r) => r.a - r.b);
  const s = sd(diffs);
  const row = {
    tell,
    a: mean(worlds.map((r) => r.a)),
    b: mean(worlds.map((r) => r.b)),
    difference: mean(diffs),
    ci: bootstrapCI(diffs),
    p: signFlipTest(diffs),
    effectSize: s ? mean(diffs) / s : 0,
    verdict: signFlipTest(diffs) < ALPHA && mean(diffs) >= MIN_EFFECT ? 'supported' : 'not supported',
    notes: Object.fromEntries(
      Object.keys(worlds[0].notes ?? {}).map((k) => {
        const v = worlds.map((r) => r.notes![k]);
        return [k, { mean: mean(v), ci: bootstrapCI(v), p: signFlipTest(v) }];
      }),
    ),
    worlds,
  };
  console.log(
    `${tell.padEnd(8)} one reliable ${f(row.a)}  both alike ${f(row.b)}  difference ${f(row.difference)} [${row.ci.map(f).join(', ')}]  p ${row.p.toFixed(4)}  ${row.verdict}`,
  );
  Object.entries(row.notes).forEach(([k, v]) =>
    console.log(`         ${k}: ${f(v.mean)} [${v.ci.map(f).join(', ')}]  p ${v.p.toFixed(4)}`),
  );
  return row;
});
if (option('out', ''))
  writeFileSync(option('out', ''), `${JSON.stringify({ seeds: [seeds[0], seeds.at(-1)], rows }, null, 1)}\n`);
