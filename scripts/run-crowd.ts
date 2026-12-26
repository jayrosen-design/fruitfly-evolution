import { writeFileSync } from 'node:fs';
import { bootstrapCI, mean, signFlipTest } from '../src/simulation/analytics/stats';
import { runCrowd } from '../src/simulation/experiments/brains';
import { type ChainPlan, runChain } from '../src/simulation/experiments/chain';
import { EXPERIMENTS } from '../src/simulation/experiments/levels';
import { ALPHA } from '../src/simulation/experiments/report';
import { option, pool } from './pool';

/**
 * Can a learner that follows the majority keep a tradition alive? It remembers where each of a dozen neighbours was last
 * seen feeding.
 *   npm run crowd -- [--seeds 28] [--from 1] [--only tests,parts,ten] [--out docs/crowd.json]
 */
const majority = { crowd: 'majority' as const };
const joint = { jointAttention: true };
/** Demonstrators show the preference they came with, and six observers at a time watch them. */
const clear: Partial<ChainPlan> = { scatter: true, relearn: false, groups: 4, cfg: majority };
const CHAINS: Record<string, Partial<ChainPlan>> = {
  'shown clearly': clear,
  'nobody watches': { ...clear, cfg: { ...majority, socialLearning: false } },
  // One thing taken away at a time.
  'no memory of neighbours': { ...clear, cfg: joint },
  'counted by share, not by majority': { ...clear, cfg: { crowd: 'share' } },
  'all observers at once': { ...clear, groups: 1 },
  'demonstrators go on learning': { ...clear, relearn: true },
  'demonstrators start where they last ate': { ...clear, scatter: false },
  ten: { ...clear, generations: 10 },
  'ten, founders taught the other light': { ...clear, generations: 10, opposite: true },
};
const [TEN, OTHER] = Object.keys(CHAINS).slice(-2);
const PARTS: Record<string, string[]> = {
  tests: ['crowd on', 'crowd off', 'level 8'],
  parts: Object.keys(CHAINS).slice(0, -2),
  ten: [TEN, OTHER],
};

const names = option('only', Object.keys(PARTS).join(','))
  .split(',')
  .flatMap((q) => PARTS[q]);
const from = Number(option('from', '1'));
const seeds = Array.from({ length: Number(option('seeds', '28')) }, (_, k) => from + k);
/** Preference of each generation, founders first. For the first three conditions, one or two scores. */
const got = await pool<number[]>(import.meta.url, names, seeds, (condition, seed) => {
  if (condition === 'level 8') {
    const { a, b } = EXPERIMENTS.find((e) => e.level === 8)!.run(seed, { cfg: majority });
    return [a, b];
  }
  if (condition in CHAINS) return runChain(seed, CHAINS[condition]).map((g) => g.preference);
  const { follow, fed } = runCrowd(seed, condition === 'crowd on' ? majority : joint);
  return [follow, fed];
});

const f = (v: number) => v.toFixed(3);
const test = (name: string, minEffect: number, a: number[], b?: number[]) => {
  const diffs = a.map((v, k) => v - (b ? b[k] : 0));
  const [difference, p] = [mean(diffs), signFlipTest(diffs)];
  const row = {
    name,
    minEffect,
    a: mean(a),
    b: b && mean(b),
    difference,
    ci: bootstrapCI(diffs),
    p,
    verdict: p < ALPHA && difference >= minEffect ? 'supported' : 'not supported',
    worlds: b ? { a, b } : { a },
  };
  console.log(
    `${name.padEnd(66)} ${f(row.a)}${b ? ` vs ${f(mean(b))}` : ''}  ${f(difference)} [${row.ci.map(f).join(', ')}]  p ${p.toFixed(4)}  ${row.verdict}`,
  );
  return row;
};
const at = (condition: string, g: number) => got.get(condition)!.map((w) => w.at(g)!);

const chains = names
  .filter((n) => n in CHAINS)
  .map((name) => {
    const worlds = got.get(name)!;
    const byGeneration = worlds[0].map((_, g) => mean(worlds.map((w) => w[g])));
    console.log(`${name.padEnd(42)} ${byGeneration.map((v) => f(v).padStart(6)).join(' ')}`);
    return { name, byGeneration, worlds };
  });

// The smallest differences that count were fixed before the reported run.
const tests = [];
if (got.has('crowd on')) {
  tests.push(
    test(
      'Follow a majority of 65 in 100, with memory or without',
      0.1,
      at('crowd on', 0),
      at('crowd off', 0),
    ),
  );
  tests.push(test('Level 8, unchanged', 0.05, at('level 8', 0), at('level 8', 1)));
}
if (got.has('nobody watches')) {
  tests.push(
    test('Four generations, watching or not', 0.05, at('shown clearly', -1), at('nobody watches', -1)),
  );
  PARTS.parts.slice(2).forEach((n) => tests.push(test(`Four generations: ${n}`, 0.05, at(n, -1))));
}
if (got.has(TEN)) {
  tests.push(test("Ten generations: the founders' light", 0.05, at(TEN, 10)));
  // Preference for the same light in both chains of a world. An inborn leaning would be the same in both.
  const apart = (g: number) => at(TEN, g).map((v, k) => v + at(OTHER, g)[k]);
  const [seventh, tenth] = [apart(7), apart(10)];
  tests.push(
    test(
      'Two chains of a world that differ in generation 7 do so in 10',
      // Reached when they differ by 0.2 both times.
      0.02,
      seventh.map((v, k) => (v * tenth[k]) / 2),
    ),
  );
}
if (option('out', ''))
  writeFileSync(
    option('out', ''),
    `${JSON.stringify({ seeds: [seeds[0], seeds.at(-1)], tests, chains }, null, 1)}\n`,
  );
