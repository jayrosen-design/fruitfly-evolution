import { mutualInformation } from '../analytics/stats';
import { BLUE_TRIANGLE, signal, type SignalSpec } from '../communication/signals';
import { LAB_CONFIG, type SimConfig } from '../config';
import { hypot } from '../hypot';
import { cloneWorld } from '../persistence/serialize';
import type { World } from '../world';
import { Lab, transplant, type Point } from './lab';

/** One replicate: the same seed, founders and schedule under two conditions. */
export interface Replicate {
  a: number;
  b: number;
  /** Secondary measures, reported but not tested. */
  notes?: Record<string, number>;
}

export interface RunOptions {
  /** Draw the agents from this world. Without it they are naive founders. */
  source?: World;
  /** Changes to the agents or arena, applied equally to both conditions. */
  cfg?: Partial<SimConfig>;
}

export interface Experiment {
  id: string;
  level: number;
  title: string;
  question: string;
  design: string;
  /** Labels of the two conditions. Support requires `a` to exceed `b`. */
  a: string;
  b: string;
  unit: string;
  /** Smallest mean difference that counts, fixed before the reported runs. */
  minEffect: number;
  cautions: string[];
  run: (seed: number, options?: RunOptions) => Replicate;
}

const RED_SQUARE = signal('square', 0);
const GREEN_STAR = signal('star', 120);

const bench = (seed: number, { source, cfg = {} }: RunOptions) => {
  const lab = source ? Lab.from(source, seed, cfg) : new Lab(seed, cfg);
  lab.run(15);
  return lab;
};

/** Which of two signals plays the trained role alternates with the seed. */
export const roles = (seed: number): [SignalSpec, SignalSpec] =>
  seed % 2 ? [BLUE_TRIANGLE, RED_SQUARE] : [RED_SQUARE, BLUE_TRIANGLE];

/**
 * Share of agents whose first visit is to `x`, minus the share whose first visit is to `y`, when both are shown, at
 * new places unless `at` names them.
 */
export function preference(
  lab: Lab,
  x: SignalSpec,
  y: SignalSpec,
  { spots = 3, seconds = 30, at: fixed }: { spots?: number; seconds?: number; at?: [Point, Point] } = {},
): number {
  const original = lab.world;
  let sum = 0;
  for (let s = 0; s < spots; s++) {
    lab.world = cloneWorld(original);
    const at = fixed?.[0] ?? lab.spot();
    const other = fixed?.[1] ?? lab.spot([at], 9);
    lab.show(x, at, seconds);
    lab.show(y, other, seconds);
    const p = lab.world.pop;
    const near = (i: number, q: Point) => hypot(p.x[i] - q[0], p.z[i] - q[1]) < 2.4;
    const undecided = new Set([...p.rows.slice(0, p.count)].filter((i) => !near(i, at) && !near(i, other)));
    const n = Math.max(1, undecided.size);
    for (let t = 0; t < seconds / lab.world.cfg.dt; t++) {
      lab.world.step();
      undecided.forEach((i) => {
        if (p.mode[i] === 1) return;
        const v = near(i, at) ? 1 : near(i, other) ? -1 : 0;
        if (!v) return;
        sum += v / n / spots;
        undecided.delete(i);
      });
    }
  }
  lab.world = original;
  return sum;
}

/** One trial watched through glass. Nobody on the observers' side is fed. */
export function demonstrate(lab: Lab, stations: { spec: SignalSpec; at: Point; food: boolean }[]): void {
  lab.clear();
  lab.deprive();
  stations.forEach((s) => {
    lab.show(s.spec, s.at, 25);
    if (s.food) lab.food([s.at[0] + 0.7, s.at[1]], 6);
  });
  lab.run(25);
  lab.clear();
  lab.run(10);
}

/** Small chamber for observation, so that observers stay within sight of the demonstrators. */
const CHAMBER = { width: 14, depth: 12 };
export const everyone = (w: World, tag?: number) =>
  [...w.pop.rows.slice(0, w.pop.count)].filter((i) => tag === undefined || w.pop.tag[i] === tag);

/** Demonstrators (tag 1) on the left of a glass wall and `n` naive observers (tag 2) on the right. */
export function glassHouse(lab: Lab, n: number): void {
  const w = transplant(lab.world, everyone(lab.world), {
    ...lab.world.cfg,
    ...CHAMBER,
    seed: lab.rng.int(1e9),
  });
  const p = w.pop;
  everyone(w).forEach((i) => {
    p.tag[i] = 1;
    p.x[i] = -0.5 - Math.abs(p.x[i]);
  });
  for (let q = 0; q < n; q++) w.addFounder(2, lab.rng.range(0.5, 6), lab.rng.range(-5, 5));
  w.apply({ do: 'barrier', kind: 'glass' });
  w.hash.rebuild(p);
  lab.world = w;
}

/** Move the observers, or the given agents, alone to a standard arena. */
export function release(lab: Lab, rows = everyone(lab.world, 2)): void {
  const { width, depth, barrier } = LAB_CONFIG;
  lab.world = transplant(lab.world, rows, {
    ...lab.world.cfg,
    width,
    depth,
    barrier,
    seed: lab.rng.int(1e9),
  });
  lab.deprive();
  lab.run(10);
}

/**
 * A scripted human at the platform. When `rewarded` is a tile, pressing it brings a drop beside the tile. When it is
 * a list of delivery times, the same drops arrive at those times whatever the agents do.
 */
function platformSession(
  lab: Lab,
  seconds: number,
  rewarded: number | { t: number; tile: number }[],
  open: (t: number) => boolean = () => true,
  each?: (t: number) => void,
) {
  const w = lab.world;
  const start = w.time;
  const presses: { t: number; tile: number }[] = [];
  const deliveries: { t: number; tile: number }[] = [];
  let ready = 0;
  const give = (tile: number) => {
    const [x, z] = w.terrain.tilePosition(tile);
    lab.food([x + 0.5, z + 0.3], 0.5);
    deliveries.push({ t: w.time - start, tile });
  };
  const queue: number[] = [];
  const off = w.on((e) => {
    if (e.type !== 'press') return;
    presses.push({ t: w.time - start, tile: e.tile });
    if (e.tile === rewarded && w.time >= ready && open(w.time - start)) {
      ready = w.time + 6;
      queue.push(e.tile);
    }
  });
  let next = 0;
  for (let k = 0; k < seconds / w.cfg.dt; k++) {
    if (k % 300 === 0) lab.deprive(0.4);
    each?.(w.time - start);
    w.step();
    while (queue.length) give(queue.pop()!);
    if (Array.isArray(rewarded))
      while (next < rewarded.length && rewarded[next].t <= w.time - start) give(rewarded[next++].tile);
  }
  off();
  return { presses, deliveries };
}

export const EXPERIMENTS: Experiment[] = [
  {
    id: 'attention',
    level: 1,
    title: 'Attention',
    question: 'Can the population recognise a repeated stimulus?',
    design:
      'One signal is shown eight times without food. Then approach to it is compared with approach to a signal never shown before. Which signal is which alternates between seeds.',
    a: 'Unfamiliar signal',
    b: 'Repeated signal',
    unit: 'approach above sham',
    minEffect: 0.05,
    cautions: [
      'A difference shows that repetition changes the response. It does not show that the signal means anything.',
    ],
    run: (seed, options = {}) => {
      const lab = bench(seed, options);
      const [old, fresh] = roles(seed);
      for (let t = 0; t < 8; t++) {
        lab.show(old, lab.spot(), 20);
        lab.run(30);
      }
      lab.deprive();
      return { a: lab.probe(fresh), b: lab.probe(old) };
    },
  },
  {
    id: 'association',
    level: 2,
    title: 'Association',
    question: 'Can individuals associate a signal with an experience?',
    design:
      'Twelve trials pair a blue triangle with sugar. The control group sees the same triangles and gets the same drops at random times and places. Both are then tested without food at three new places.',
    a: 'Signal paired with sugar',
    b: 'Truly random control',
    unit: 'approach above sham',
    minEffect: 0.1,
    cautions: [
      'Randomly placed drops are harder to find, so control agents eat less. Discrimination (level 5) removes that difference.',
      'The control is not at zero: chance pairings and resemblance to the drop give the signal some value.',
    ],
    run: (seed, options = {}) => {
      const [a, b] = [true, false].map((paired) => {
        const lab = bench(seed, options);
        lab.train(BLUE_TRIANGLE, { paired });
        lab.deprive();
        const p = lab.world.pop;
        const meals = p.rows.slice(0, p.count).reduce((s, i) => s + p.meals[i], 0) / p.count;
        return { rate: lab.probe(BLUE_TRIANGLE), other: paired ? lab.probe(RED_SQUARE) : 0, meals };
      });
      return {
        a: a.rate,
        b: b.rate,
        notes: {
          'untrained signal, paired group': a.other,
          'meals each, paired': a.meals,
          'meals each, control': b.meals,
        },
      };
    },
  },
  {
    id: 'memory',
    level: 3,
    title: 'Memory',
    question: 'Can individuals retain an association over time?',
    design:
      'As level 2, followed by one simulated day in which the signal never appears. Agents are kept fed during the wait and made hungry again for the test.',
    a: 'Paired, one day later',
    b: 'Random control, one day later',
    unit: 'approach above sham',
    minEffect: 0.1,
    cautions: ['One simulated day is four minutes of simulated time and about a ninth of a lifespan.'],
    run: (seed, options = {}) => {
      const [a, b] = [true, false].map((paired) => {
        const lab = bench(seed, options);
        lab.train(BLUE_TRIANGLE, { paired });
        lab.deprive();
        const before = paired ? lab.probe(BLUE_TRIANGLE) : 0;
        lab.deprive(0.95);
        lab.run(lab.world.cfg.dayLength);
        lab.deprive();
        return { before, after: lab.probe(BLUE_TRIANGLE) };
      });
      return { a: a.after, b: b.after, notes: { 'paired, before the delay': a.before } };
    },
  },
  {
    id: 'generalisation',
    level: 4,
    title: 'Generalisation',
    question: 'Can individuals recognise a signal in a different environment?',
    design:
      'Trained and control groups are moved to an unfamiliar landscape with rocks and mushrooms, at dusk, and tested with a signal two thirds the size.',
    a: 'Paired, new environment',
    b: 'Random control, new environment',
    unit: 'approach above sham',
    minEffect: 0.1,
    cautions: ['Only place, light and size change. Colour and shape stay the same.'],
    run: (seed, options = {}) => {
      const [a, b] = [true, false].map((paired) => {
        const lab = bench(seed, options);
        lab.train(BLUE_TRIANGLE, { paired });
        const from = lab.world;
        lab.world = transplant(from, [...from.pop.rows.slice(0, from.pop.count)], {
          ...LAB_CONFIG,
          landscape: true,
          seed: seed + 50_000,
        });
        lab.world.tick = Math.round((0.5 * lab.world.cfg.dayLength) / lab.world.cfg.dt);
        lab.world.resume();
        lab.run(10);
        lab.deprive();
        return lab.probe({ ...BLUE_TRIANGLE, size: 1 });
      });
      return { a, b };
    },
  },
  {
    id: 'discrimination',
    level: 5,
    title: 'Discrimination',
    question: 'Can individuals distinguish between multiple signals?',
    design:
      'One signal is always paired with sugar and the other never is, equally often. Which one alternates between seeds. Each is then tested alone.',
    a: 'Rewarded signal',
    b: 'Unrewarded signal',
    unit: 'approach above sham',
    minEffect: 0.1,
    cautions: [
      'The two signals differ in colour and shape. Pilot runs suggest colour carries most of the difference.',
    ],
    run: (seed, options = {}) => {
      const [plus, minus] = roles(seed);
      const lab = bench(seed, options);
      lab.train(plus, { paired: true, decoy: minus });
      lab.deprive();
      return { a: lab.probe(plus), b: lab.probe(minus) };
    },
  },
  {
    id: 'choice',
    level: 6,
    title: 'Choice',
    question: 'Can individuals select between competing signals?',
    design:
      'After the training of level 5 both signals are shown at once. The control group had neither signal paired with food.',
    a: 'Trained group',
    b: 'Untrained group',
    unit: 'first visits to the rewarded signal minus the other',
    minEffect: 0.1,
    cautions: ['First visits are counted, so an agent that samples both is scored by where it went first.'],
    run: (seed, options = {}) => {
      const [plus, minus] = roles(seed);
      const [a, b] = [true, false].map((paired) => {
        const lab = bench(seed, options);
        lab.train(plus, { paired, decoy: minus });
        lab.deprive();
        return preference(lab, plus, minus);
      });
      return { a, b };
    },
  },
  {
    id: 'social',
    level: 7,
    title: 'Social learning',
    question: 'Can inexperienced individuals acquire behaviour from experienced ones?',
    design:
      'Naive observers behind glass watch demonstrators feed beside a signal. In the control they watch the same signal and demonstrators without food. Observers are never fed. The demonstrators and the glass are then removed and the observers tested.',
    a: 'Watched feeding at the signal',
    b: 'Watched the signal without feeding',
    unit: 'approach above sham',
    minEffect: 0.05,
    cautions: [
      'That seeing another agent feed is reinforcing is built into the agents (gene "socialLearning"). What is tested is whether it is enough to transfer a specific association.',
    ],
    run: (seed, { cfg } = {}) => {
      const [a, b] = [true, false].map((food) => {
        const lab = new Lab(seed, { ...cfg, founders: 40 });
        glassHouse(lab, 24);
        for (let t = 0; t < 16; t++)
          demonstrate(lab, [{ spec: BLUE_TRIANGLE, at: [-1.4, lab.rng.range(-3.5, 3.5)], food }]);
        release(lab);
        const p = lab.world.pop;
        const seen = p.rows.slice(0, p.count).reduce((s, i) => s + p.observed[i], 0) / p.count;
        return { rate: lab.probe(BLUE_TRIANGLE), seen };
      });
      return {
        a: a.rate,
        b: b.rate,
        notes: { 'feeding bouts seen each, watched': a.seen, 'feeding bouts seen each, control': b.seen },
      };
    },
  },
  {
    id: 'culture',
    level: 8,
    title: 'Cultural transmission',
    question: 'Can a learned convention persist across generations?',
    design:
      'A transmission chain. Founders learn to prefer one of two signals. From then on both signals hold equal food. Each generation of naive observers watches the previous one through glass, then replaces it. Preference is measured in the fourth generation after the founders. In the control, observational learning is switched off.',
    a: 'Fourth generation, social learning on',
    b: 'Fourth generation, social learning off',
    unit: "first visits to the founders' signal minus the other",
    minEffect: 0.05,
    cautions: [
      'Generations are replaced by the experimenter all at once, which is stricter than overlapping lifetimes.',
      'Observers stand close together and mostly notice each other, so none can tell which light more demonstrators chose.',
    ],
    run: (seed, { cfg } = {}) => {
      const [plus, minus] = roles(seed);
      const [a, b] = [true, false].map((socialLearning) => {
        const lab = new Lab(seed, { ...cfg, founders: 40, socialLearning });
        lab.run(10);
        lab.train(plus, { paired: true, decoy: minus, trials: 10 });
        lab.deprive();
        const founders = preference(lab, plus, minus, { spots: 2 });
        for (let g = 0; g < 4; g++) {
          glassHouse(lab, 24);
          const side = lab.rng.next() < 0.5 ? 1 : -1;
          for (let t = 0; t < 12; t++) {
            const s = t % 2 ? side : -side;
            demonstrate(lab, [
              { spec: plus, at: [-1.4, 3 * s], food: true },
              { spec: minus, at: [-1.4, -3 * s], food: true },
            ]);
          }
          release(lab);
        }
        return { founders, last: preference(lab, plus, minus, { spots: 4 }) };
      });
      return { a: a.last, b: b.last, notes: { "founders' preference": a.founders } };
    },
  },
  {
    id: 'reciprocal',
    level: 9,
    title: 'Reciprocal communication',
    question: 'Can agents generate signals that consistently influence the human?',
    design:
      'A scripted human answers presses of one tile by placing a drop beside it. In the yoked control, other agents get the same drops at the same times, whatever they do.',
    a: 'Presses answered',
    b: 'Yoked: same food, no answer',
    unit: 'presses of the target tile per agent per hour, final third',
    minEffect: 0.5,
    cautions: [
      'A higher rate shows operant learning: the press is repeated because it paid. It is not evidence of an intention to inform.',
      'The answer is automated here so that it can be repeated exactly.',
    ],
    run: (seed, options = {}) => {
      const target = [0, 2, 6, 8, 4][seed % 5];
      const setup = { ...options, cfg: { ...options.cfg, platform: true } };
      const live = bench(seed, setup);
      const first = platformSession(live, 900, target);
      // Different agents: with the same seed and the same deliveries the yoked world would be the same world.
      const yoked = bench(seed + 500_000, setup);
      const second = platformSession(yoked, 900, first.deliveries);
      const rate = (s: typeof first, n: number) =>
        (s.presses.filter((q) => q.t > 600 && q.tile === target).length / n / 300) * 3600;
      const all = first.presses.filter((q) => q.t > 600);
      return {
        a: rate(first, live.world.pop.count),
        b: rate(second, yoked.world.pop.count),
        notes: {
          'share of presses on the target': all.length
            ? all.filter((q) => q.tile === target).length / all.length
            : 0,
          answers: first.deliveries.length,
        },
      };
    },
  },
  {
    id: 'composition',
    level: 10,
    title: 'Compositional communication',
    question: 'Can combinations of learned signals produce meaningful responses to unfamiliar combinations?',
    design:
      'A blue ring and a white disc flashing twice are each paired with sugar on separate trials. The test is a combination never shown, a blue disc flashing twice, against the better of its two trained parts.',
    a: 'Unfamiliar combination',
    b: 'Better single part',
    unit: 'approach above sham',
    minEffect: 0.05,
    cautions: [
      'A stronger response to the combination shows that learned values add. Adding is necessary for compositional meaning but far from sufficient.',
    ],
    run: (seed, options = {}) => {
      const blue = signal('ring', 230);
      const flash = signal('circle', 0, { sat: 0, light: 0.8, flashes: 2 });
      const lab = bench(seed, options);
      lab.train(blue, { paired: true, trials: 7 });
      lab.train(flash, { paired: true, trials: 7 });
      lab.deprive();
      const parts = [lab.probe(blue), lab.probe(flash)];
      return {
        a: lab.probe(signal('circle', 230, { flashes: 2 })),
        b: Math.max(...parts),
        notes: { 'untrained combination': lab.probe(signal('star', 120, { flashes: 3 })) },
      };
    },
  },
  {
    id: 'displacement',
    level: 11,
    title: 'Displacement',
    question: 'Can a signal influence behaviour concerning something not currently perceptible?',
    design:
      'During training a signal on the left always means that food is present at a fixed place on the right, out of view. In the control the signal and that food are unrelated. The test shows the signal alone and counts visits to the empty food place, above visits without the signal.',
    a: 'Signal predicted distant food',
    b: 'Signal unrelated to the food',
    unit: 'visits to the distant place caused by the signal',
    minEffect: 0.05,
    cautions: [
      'Unless `placeCues` is switched on, these agents have no mechanism that links a signal to a place other than its own. With it the light still draws agents to itself and away from the food, so a negative result is expected either way.',
    ],
    run: (seed, options = {}) => {
      const here: Point = [-9, 0];
      const there: Point = [8, 0];
      const [a, b] = [true, false].map((paired) => {
        const lab = bench(seed, options);
        for (let t = 0; t < 14; t++) {
          for (let half = 0; half < 2; half++) {
            lab.clear();
            lab.deprive();
            if (half === 0) lab.show(GREEN_STAR, here, 25);
            if (paired ? half === 0 : lab.rng.next() < 0.5) lab.food(there);
            lab.run(25);
          }
        }
        lab.clear();
        lab.deprive();
        const original = lab.world;
        lab.world = cloneWorld(original);
        lab.show(GREEN_STAR, here, 30);
        const shown = lab.reach(there, 30);
        lab.world = cloneWorld(original);
        return shown - lab.reach(there, 30);
      });
      return { a, b };
    },
  },
  {
    id: 'contact',
    level: 12,
    title: 'First contact',
    question: 'Can the human and an agent population maintain a repeatable, two-way exchange?',
    design:
      'Two lights take turns beside the platform. While the "yes" light shows, pressing the target tile brings a drop; while the "no" light shows, it does not. A two-way exchange requires more presses under "yes".',
    a: 'Presses under the "yes" light',
    b: 'Presses under the "no" light',
    unit: 'presses of the target tile per agent per hour, final half',
    minEffect: 0.5,
    cautions: [
      'Even a positive result would be a conditional habit, not a conversation.',
      'Agents may press more under "yes" partly because food is nearby then.',
    ],
    run: (seed, options = {}) => {
      const target = [0, 2, 6, 8, 4][seed % 5];
      const [yes, no] = roles(seed);
      const lab = bench(seed, { ...options, cfg: { ...options.cfg, platform: true } });
      const { platform } = lab.world.terrain;
      const at: Point = [platform.x, platform.z - 4.6];
      const isYes = (t: number) => Math.floor(t / 30) % 2 === 0;
      let last = -1;
      const s = platformSession(lab, 1200, target, isYes, (t) => {
        const block = Math.floor(t / 30);
        if (block === last) return;
        last = block;
        lab.clear();
        lab.show(isYes(t) ? yes : no, at, 30);
      });
      const late = s.presses.filter((q) => q.t > 600 && q.tile === target);
      const n = lab.world.pop.count;
      const count = (want: boolean) => late.filter((q) => isYes(q.t) === want).length;
      const windows = Array.from({ length: 60 }, (_, k) => ({
        yes: isYes(600 + k * 10),
        hit: late.some((q) => q.t >= 600 + k * 10 && q.t < 610 + k * 10),
      }));
      const cell = (y: boolean, h: boolean) => windows.filter((q) => q.yes === y && q.hit === h).length;
      return {
        a: (count(true) / n / 300) * 3600,
        b: (count(false) / n / 300) * 3600,
        notes: {
          'bits shared by light and press': mutualInformation([
            [cell(true, true), cell(true, false)],
            [cell(false, true), cell(false, false)],
          ]),
        },
      };
    },
  },
];
