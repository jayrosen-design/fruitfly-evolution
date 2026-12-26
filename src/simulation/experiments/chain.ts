import { MODE } from '../agents/population';
import { valuesOf } from '../analytics/knowledge';
import { mean } from '../analytics/stats';
import type { SimConfig } from '../config';
import { G, NG } from '../evolution/genome';
import { Lab, settle, type Point } from './lab';
import { everyone, glassHouse, preference, release, roles } from './levels';

/** What a transmission chain can vary. The defaults repeat the procedure of level 8. */
export interface ChainPlan {
  generations: number;
  /** Trials that each generation watches. */
  trials: number;
  /** Put demonstrators at random places before every trial, so that they do not start where the last one ended. */
  scatter: boolean;
  /** Replace the oldest third of the demonstrators at a time instead of all at once. */
  overlap: boolean;
  /** Groups of observers that watch one after another, so that they notice demonstrators and not mostly one another. */
  groups: number;
  /** Teach the founders the other light of the pair. */
  opposite: boolean;
  /** Distance of each light from the middle, in cm. */
  station: number;
  /** Multiplies what one observed meal is worth to an observer. */
  watching: number;
  /** Where food lies: at both lights, or at one, which is the founders' light in this share of the trials. */
  food: 'both' | number;
  /** Whether demonstrators go on learning from their own meals while they demonstrate. */
  relearn: boolean;
  cfg: Partial<SimConfig>;
}

export const LEVEL_8: ChainPlan = {
  generations: 4,
  trials: 12,
  scatter: false,
  overlap: false,
  groups: 1,
  opposite: false,
  station: 3,
  watching: 1,
  food: 'both',
  relearn: true,
  cfg: {},
};

/** The state of the chain after one generation. */
export interface Link {
  /** First visits to the founders' light minus the other, both shown without food. */
  preference: number;
  /** Learned value of the founders' light and of the other. */
  plus: number;
  minus: number;
  /** Share of the feeding this generation watched that took place at the founders' light. */
  fed: number;
}

const COHORTS = 3;

/** The founders' light, then the other one. */
const lights = (seed: number, { opposite }: ChainPlan) => roles(opposite ? seed + 1 : seed);

/** One generation watches the one before it. Returns the share of feeding at the founders' light. */
function teach(lab: Lab, plan: ChainPlan, observers: number): number {
  const [plus, minus] = lights(lab.seed, plan);
  glassHouse(lab, observers);
  const w = lab.world;
  const p = w.pop;
  const elders = everyone(w, 1);
  const rates = elders.map((i) => p.genes[i * NG + G.learnRate]);
  if (!plan.relearn) elders.forEach((i) => (p.genes[i * NG + G.learnRate] = 0));
  everyone(w, 2).forEach((i) => (p.genes[i * NG + G.socialLearning] *= plan.watching));
  const side = lab.rng.next() < 0.5 ? 1 : -1;
  const { food } = plan;
  const at =
    food === 'both'
      ? []
      : lab.rng.shuffle(Array.from({ length: plan.trials }, (_, t) => t < Math.round(food * plan.trials)));
  let here = 0;
  let there = 0;
  for (let t = 0; t < plan.trials; t++) {
    const s = t % 2 ? side : -side;
    const places: Point[] = [
      [-1.4, plan.station * s],
      [-1.4, -plan.station * s],
    ];
    lab.clear();
    lab.deprive();
    if (plan.scatter) {
      elders.forEach((i) => {
        p.x[i] = -lab.rng.range(0.5, 6);
        p.z[i] = lab.rng.range(-5, 5);
        p.y[i] = w.terrain.height(p.x[i], p.z[i]);
        p.mode[i] = MODE.WALK;
        p.goalU[i] = 0;
      });
      w.hash.rebuild(p);
    }
    [plus, minus].forEach((spec, k) => {
      lab.show(spec, places[k], 25);
      if (food === 'both' || at[t] === (k === 0)) lab.food([places[k][0] + 0.7, places[k][1]], 6);
    });
    for (let k = 0; k < 25 / w.cfg.dt; k++) {
      w.step();
      elders.forEach((i) => {
        if (p.mode[i] !== MODE.FEED || p.reward[i] <= 0) return;
        if (p.z[i] * s > 0) here++;
        else there++;
      });
    }
    lab.clear();
    lab.run(10);
  }
  elders.forEach((i, n) => (p.genes[i * NG + G.learnRate] = rates[n]));
  return here / Math.max(1, here + there);
}

/** A chain in which founders learn to prefer one light and each generation watches the one before. Founders come first. */
export function runChain(seed: number, options: Partial<ChainPlan> = {}): Link[] {
  const plan = { ...LEVEL_8, ...options };
  const [plus, minus] = lights(seed, plan);
  const lab = new Lab(seed, { founders: 40, ...plan.cfg });
  const state = (fed: number): Link => ({
    preference: preference(lab, plus, minus, { spots: 4 }),
    plus: mean([...valuesOf(lab.world, plus)]),
    minus: mean([...valuesOf(lab.world, minus)]),
    fed,
  });
  lab.run(10);
  lab.train(plus, { paired: true, decoy: minus, trials: 10 });
  lab.deprive();
  const links = [state(1)];
  const size = 24;
  if (plan.overlap) release(lab, everyone(lab.world).slice(0, size));
  for (let g = 0; g < plan.generations; g++) {
    let fed = 0;
    if (plan.overlap) {
      for (let c = 0; c < COHORTS; c++) {
        fed += teach(lab, plan, size / COHORTS) / COHORTS;
        // Identity numbers rise with birth, so the smallest belong to the oldest.
        const { id } = lab.world.pop;
        release(
          lab,
          everyone(lab.world)
            .sort((x, y) => id[x] - id[y])
            .slice(size / COHORTS),
        );
      }
    } else {
      const elders = lab.world;
      const [first, ...others] = Array.from({ length: plan.groups }, () => {
        lab.world = elders;
        fed += teach(lab, plan, size / plan.groups) / plan.groups;
        return lab.world;
      });
      others.forEach((w) =>
        settle(w, everyone(w, 2), first).forEach((i) => (first.pop.id[i] = first.pop.nextId++)),
      );
      lab.world = first;
      release(lab);
    }
    links.push(state(fed));
  }
  return links;
}
