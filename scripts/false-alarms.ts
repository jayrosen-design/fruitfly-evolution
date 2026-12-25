import { writeFileSync } from 'node:fs';
import type { Discovery, DiscoveryKind } from '../src/simulation/analytics/discovery';
import { wilson } from '../src/simulation/analytics/stats';
import { BLUE_TRIANGLE, signal } from '../src/simulation/communication/signals';
import { DEFAULT_CONFIG, type SimConfig } from '../src/simulation/config';
import { NC, NS } from '../src/simulation/evolution/genome';
import { FULL_LESSON } from '../src/simulation/experiments/lesson';
import { Laboratory } from '../src/simulation/laboratory';
import { Rng } from '../src/simulation/rng';
import { type Command, World } from '../src/simulation/world';
import { option, pool } from './pool';

/**
 * How often does the journal report something that cannot be there? Whole terrariums with a busy scripted human.
 *   npm run alarms -- [--worlds 100] [--from 1] [--days 8] [--only "nothing to find"] [--out docs/alarms.json]
 *
 * "Nothing to find": no learning of any kind, and signals produced at random at one rate by everybody, so that every
 * finding about learning, signalling or culture is false. "No watching": agents learn from their own meals, but not by
 * watching or listening, so that findings of social learning and tradition are false. "As in the app": the same visit
 * with everything on, which shows which criteria this visit can meet at all.
 *
 * "Only answers": no lights. From the second day on, every press of the middle tile is answered with food beside it, so
 * that a real exchange can form. "Answers without learning": the same where none can, though the food still draws
 * agents to the tile.
 *
 * "A full lesson": the teaching session offered in Rosetta and nothing else, with and without learning.
 */
interface Setup {
  cfg: Partial<SimConfig>;
  babble?: boolean;
  onlyAnswers?: boolean;
  lesson?: boolean;
  impossible: DiscoveryKind[];
}
const WORLDS: Record<string, Setup> = {
  'nothing to find': {
    cfg: { learning: false, socialLearning: false },
    babble: true,
    impossible: [
      'association',
      'combination',
      'social-learning',
      'tradition',
      'agent-signal',
      'divergence',
      'transmission',
      'reciprocal',
    ],
  },
  'no watching': {
    cfg: { socialLearning: false },
    impossible: ['social-learning', 'tradition'],
  },
  'as in the app': { cfg: {}, impossible: [] },
  'only answers': { cfg: { foodPerDay: 90 }, onlyAnswers: true, impossible: [] },
  'answers without learning': {
    cfg: { foodPerDay: 90, learning: false, socialLearning: false },
    onlyAnswers: true,
    impossible: ['reciprocal'],
  },
  'a full lesson': { cfg: {}, lesson: true, impossible: [] },
  'a lesson without learning': {
    cfg: { learning: false, socialLearning: false },
    lesson: true,
    impossible: ['association', 'combination', 'social-learning', 'tradition', 'transmission'],
  },
};
const DAYS = Number(option('days', '8'));

type Row = Pick<Discovery, 'kind' | 'title' | 'p' | 'evidence'> & { day: number };

const findings = (lab: Laboratory): Row[] =>
  lab.discoveries.data.found.map(({ kind, title, p, evidence, time }) => ({
    kind,
    title,
    p,
    evidence,
    day: time / lab.world.cfg.dayLength,
  }));

/** Two lights that are sometimes paired with food, their combination and an unrelated one, a barrier, and answers to one tile. */
function visit(condition: string, seed: number): Row[] {
  const { cfg, babble, onlyAnswers, lesson } = WORLDS[condition];
  const world = new World({ ...DEFAULT_CONFIG, ...cfg, seed });
  const lab = new Laboratory(world);
  if (lesson) {
    lab.run(100);
    lab.teach({ spec: BLUE_TRIANGLE, ...FULL_LESSON });
    while (lab.teaching) lab.step();
    // The journal needs to see it twice, 40 seconds apart.
    lab.run(1000);
    return findings(lab);
  }
  const rng = new Rng(seed + 50_000);
  const day = world.cfg.dayLength;
  const lights = [BLUE_TRIANGLE, signal('square', 130), signal('triangle', 130), signal('star', 60)];
  const todo: Command[] = [];
  let answered = 0;
  world.on((e) => {
    if (
      e.type !== 'press' ||
      e.tile !== 4 ||
      world.time < day ||
      world.time - answered < (onlyAnswers ? 4 : 12)
    )
      return;
    answered = world.time;
    if (onlyAnswers) {
      const [x, z] = world.terrain.tilePosition(4);
      todo.push({ do: 'fruit', kind: 'drop', x: x + 0.5, z: z + 0.3, mass: 0.5 });
      return;
    }
    const { platform } = world.terrain;
    const turn = rng.range(0, 2 * Math.PI);
    todo.push({
      do: 'fruit',
      kind: 'drop',
      x: platform.x + 4.5 * Math.cos(turn),
      z: platform.z + 4.5 * Math.sin(turn),
    });
  });
  const showings = new Array(lights.length).fill(0) as number[];
  let order: number[] = [];
  const show = (n: number) => {
    if (n === (3 * day) / world.cfg.dt) lab.apply({ do: 'barrier', kind: 'opaque' });
    if (n === (5 * day) / world.cfg.dt) lab.apply({ do: 'barrier', kind: 'none' });
    // Every 30 seconds for five days, then every 90, so that some agents grow up without having eaten in the light.
    if (n % (world.time < 5 * day ? 300 : 900) !== 100) return;
    if (!order.length) order = rng.shuffle(lights.map((_, k) => k));
    const k = order.pop()!;
    const x = rng.range(-17, 17);
    const z = rng.range(-10, 10);
    lab.apply({ do: 'signal', spec: lights[k], x, z, seconds: 25 });
    // The first four showings of every light, and all after the fifth day, are without food.
    if (k < 2 && showings[k]++ >= 4 && showings[k] % 2 && world.time < 5 * day)
      lab.apply({ do: 'fruit', kind: 'drop', x: x + 0.7, z });
  };
  for (let n = 0; n < (DAYS * day) / world.cfg.dt; n++) {
    if (!onlyAnswers) show(n);
    todo.splice(0).forEach((c) => lab.apply(c));
    if (babble) {
      const { signalInnate } = world.pop;
      for (let k = 0; k < signalInnate.length; k++) signalInnate[k] = k % (NC * NS) < NS ? -4.5 : 0;
    }
    lab.step();
  }
  return findings(lab);
}

const names = option('only', '') ? option('only', '').split(',') : Object.keys(WORLDS);
const from = Number(option('from', '1'));
const seeds = Array.from({ length: Number(option('worlds', '100')) }, (_, k) => from + k);
const got = await pool<Row[]>(import.meta.url, names, seeds, visit);

const pct = (v: number) => `${(100 * v).toFixed(1)}%`;
const report = [...got].map(([condition, worlds]) => {
  const { impossible } = WORLDS[condition];
  const kinds = [...new Set([...impossible, ...worlds.flat().map((d) => d.kind)])];
  console.log(
    `\n${condition}: ${worlds.length} worlds${WORLDS[condition].lesson ? '' : `, ${DAYS} days each`}`,
  );
  const rows = kinds.map((kind) => {
    const hit = worlds.filter((w) => w.some((d) => d.kind === kind)).length;
    const row = {
      kind,
      false: impossible.includes(kind),
      worlds: hit,
      findings: worlds.flat().filter((d) => d.kind === kind).length,
      ci: wilson(hit, worlds.length),
    };
    console.log(
      `${row.false ? 'false' : 'other'}  ${kind.padEnd(16)} ${String(hit).padStart(4)} worlds  ${pct(hit / worlds.length).padStart(6)}  [${row.ci.map(pct).join(', ')}]`,
    );
    return row;
  });
  const any = worlds.filter((w) => w.some((d) => impossible.includes(d.kind))).length;
  const ci = wilson(any, worlds.length);
  console.log(
    `any false finding ${any} of ${worlds.length} worlds, ${pct(any / worlds.length)} [${ci.map(pct).join(', ')}]`,
  );
  return {
    condition,
    worlds: worlds.length,
    days: WORLDS[condition].lesson ? undefined : DAYS,
    any,
    ci,
    rows,
    alarms: worlds.flatMap((w, k) =>
      w.filter((d) => impossible.includes(d.kind)).map((d) => ({ seed: seeds[k], ...d })),
    ),
  };
});
if (option('out', ''))
  writeFileSync(
    option('out', ''),
    `${JSON.stringify({ seeds: [seeds[0], seeds.at(-1)], report }, null, 1)}\n`,
  );
else report.forEach((r) => r.alarms.slice(0, 12).forEach((a) => console.log(JSON.stringify(a))));
