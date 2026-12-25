import { writeFileSync } from 'node:fs';
import { bootstrapCI, mean, sd, signFlipTest } from '../src/simulation/analytics/stats';
import { type ChainPlan, type Link, runChain } from '../src/simulation/experiments/chain';
import { option, pool } from './pool';

/**
 * Why does a tradition not last? Transmission chains, and single links of them, under different conditions.
 *   npm run chain -- [--seeds 14] [--from 1] [--only "level 8,joint attention"] [--out docs/transmission.json]
 */
const joint = { jointAttention: true };
const shown = { scatter: true, relearn: false };
const PLANS: Record<string, Partial<ChainPlan>> = {
  'level 8': {},
  'nobody watches': { cfg: { socialLearning: false } },
  'food at one light': { food: 1 },
  // The variations named in the roadmap.
  'three times the trials': { trials: 36 },
  'watching worth a meal': { watching: 1.5 },
  'overlapping generations': { overlap: true },
  // One remedy for each cause found on the development seeds, then all of them.
  'preference shown': shown,
  'joint attention': { cfg: joint },
  'shared error': { cfg: { sharedError: true } },
  'preference shown, joint attention': { ...shown, cfg: joint },
  'follow the majority': { station: 2, scatter: true, cfg: { ...joint, conformist: true } },
  everything: { ...shown, station: 2, trials: 24, cfg: { ...joint, sharedError: true, conformist: true } },
  // One generation, watching demonstrators whose food lies at the first light in a given share of the trials.
  ...Object.fromEntries(
    [0.5, 0.67, 0.83, 1].flatMap((food) => [
      [`uptake ${food}`, { ...shown, generations: 1, food }],
      [`uptake ${food}, joint attention`, { ...shown, generations: 1, food, cfg: joint }],
    ]),
  ),
};

const names = option('only', '') ? option('only', '').split(',') : Object.keys(PLANS);
const from = Number(option('from', '1'));
const seeds = Array.from({ length: Number(option('seeds', '14')) }, (_, k) => from + k);
const got = await pool<Link[]>(import.meta.url, names, seeds, (c, seed) => runChain(seed, PLANS[c]));

const f = (v: number) => v.toFixed(3).padStart(6);
const rows = [...got].map(([name, chains]) => {
  const last = chains.map((c) => c[c.length - 1].preference);
  const by = (k: keyof Link) => chains[0].map((_, g) => mean(chains.map((c) => c[g][k])));
  const s = sd(last);
  const row = {
    name,
    preference: by('preference'),
    fed: by('fed').slice(1),
    plus: by('plus'),
    minus: by('minus'),
    last: mean(last),
    ci: bootstrapCI(last),
    p: signFlipTest(last),
    effectSize: s ? mean(last) / s : 0,
    worlds: last,
  };
  console.log(
    `${name.padEnd(42)} preference ${row.preference.map(f).join(' ')} | fed ${row.fed.map(f).join(' ')} | last ${f(row.last)} [${row.ci.map(f).join(', ')}] p ${row.p.toFixed(4)}`,
  );
  return row;
});
if (option('out', ''))
  writeFileSync(option('out', ''), `${JSON.stringify({ seeds: [seeds[0], seeds.at(-1)], rows }, null, 1)}\n`);
