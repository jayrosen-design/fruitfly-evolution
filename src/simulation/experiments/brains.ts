import { MODE } from '../agents/population';
import { valuesOf } from '../analytics/knowledge';
import { mean } from '../analytics/stats';
import { signal } from '../communication/signals';
import { cloneWorld } from '../persistence/serialize';
import type { SimConfig } from '../config';
import { G, NG } from '../evolution/genome';
import { hypot } from '../hypot';
import type { World } from '../world';
import { Lab, type Point } from './lab';
import { everyone, glassHouse, preference, release, roles } from './levels';

/** Both lights appear in the middle. Which one it is says at which side the food lies. */
const MIDDLE: Point = [0, 0];
const SIDES: [Point, Point] = [
  [-7, 0],
  [7, 0],
];
const ON = 40;

const near = (x: number, z: number, at: Point, r: number) => hypot(x - at[0], z - at[1]) < r;
const remembers = ({ pop: { places } }: World, i: number, at: Point) =>
  [0, 3].some((q) => places[i * 6 + q + 2] > 0.02 && near(places[i * 6 + q], places[i * 6 + q + 1], at, 3));

export interface PlaceResult {
  /** Share of agents whose first visit is to the side the light stood for, minus the share that goes to the other. */
  right: number;
  /** Share of agents that remember both sides as feeding places when the test begins. */
  know: number;
}

/**
 * Can a light stand for a place elsewhere? A fairer test than level 11, in which few agents ever find the distant food,
 * because the light itself keeps them. Here agents meet both places equally often and only the light tells them apart.
 */
export function runPlaces(seed: number, cfg: Partial<SimConfig> = {}, trials = 24): PlaceResult {
  const lab = new Lab(seed, cfg);
  lab.run(15);
  const lights = roles(seed).map((s) => ({ ...s, size: 2.5 }));
  const sides = lab.rng.next() < 0.5 ? SIDES : ([SIDES[1], SIDES[0]] as typeof SIDES);
  for (let t = 0; t < trials; t += 2) {
    lab.rng.shuffle([0, 1]).forEach((k) => {
      lab.clear();
      lab.deprive();
      lab.show(lights[k], MIDDLE, ON);
      // Several drops, or most agents would never find any, but close enough to be remembered as one place.
      lab.heap(sides[k]);
      lab.run(ON);
    });
  }
  lab.clear();
  lab.run(15);
  lab.deprive();
  lab.midway();
  const original = lab.world;
  const agents = everyone(original);
  const know = agents.filter((i) => sides.every((at) => remembers(original, i, at))).length / agents.length;
  let sum = 0;
  lights.forEach((light, k) => {
    lab.world = cloneWorld(original);
    const w = lab.world;
    const p = w.pop;
    lab.show(light, MIDDLE, ON);
    const undecided = new Set(agents);
    for (let s = 0; s < ON / w.cfg.dt; s++) {
      w.step();
      undecided.forEach((i) => {
        const at = [0, 1].find((q) => near(p.x[i], p.z[i], sides[q], 2.4));
        if (at === undefined) return;
        sum += (at === k ? 1 : -1) / agents.length / 2;
        undecided.delete(i);
      });
    }
  });
  lab.world = original;
  return { right: sum, know };
}

export interface DistantResult {
  /** Share of agents that visit the place within 30 seconds while the light shows, and in the same moments without it. */
  shown: number;
  dark: number;
  /** Share of agents that remember the place when the test begins. */
  know: number;
  /** Learned value of the light itself. */
  worth: number;
}

/**
 * Level 11 with better teaching. The light still shows on the left and the food still lies on the right, out of view.
 * But agents start every trial in the middle, for 40 seconds and not 25, and find five drops and not one.
 */
export function runDistant(seed: number, cfg: Partial<SimConfig>, paired: boolean): DistantResult {
  const light = signal('star', 120);
  const [here, there]: Point[] = [
    [-9, 0],
    [8, 0],
  ];
  const lab = new Lab(seed, cfg);
  lab.run(15);
  for (let half = 0; half < 28; half++) {
    lab.clear();
    lab.deprive();
    lab.midway();
    const lit = half % 2 === 0;
    if (lit) lab.show(light, here, ON);
    if (paired ? lit : lab.rng.next() < 0.5) lab.heap(there);
    lab.run(ON);
  }
  lab.clear();
  lab.run(15);
  lab.deprive();
  lab.midway();
  const original = lab.world;
  const agents = everyone(original);
  const know = agents.filter((i) => remembers(original, i, there)).length / agents.length;
  lab.world = cloneWorld(original);
  lab.show(light, here, 30);
  const shown = lab.reach(there, 30);
  lab.world = cloneWorld(original);
  return { shown, dark: lab.reach(there, 30), know, worth: mean([...valuesOf(original, light)]) };
}

export interface ExchangeResult {
  /** Presses a minute that an agent on a tile makes while each light shows, in the second half. */
  yes: number;
  no: number;
  /** Paid presses for each agent, over the whole session. */
  paid: number;
}

/**
 * Can an agent learn to answer one light and not another? Two lights take turns beside the platform. Pressing any tile
 * pays while one of them shows, or only `target`, as in level 12, which has few paid presses, about one for every three
 * agents. Presses are counted for the time spent on the tiles that can pay, because food draws agents to them.
 */
export function runExchange(
  seed: number,
  cfg: Partial<SimConfig> = {},
  minutes = 150,
  target?: number,
): ExchangeResult {
  const [yes, no] = roles(seed);
  const lab = new Lab(seed, { founders: 10, ...cfg, platform: true });
  lab.run(15);
  const w = lab.world;
  const p = w.pop;
  const { platform } = w.terrain;
  const pays = (tile: number) => (target === undefined ? tile >= 0 : tile === target);
  const drops: number[] = [];
  const presses = [0, 0];
  const onTile = [0, 0];
  let light = 0;
  let late = false;
  let paid = 0;
  const off = w.on((e) => {
    if (e.type !== 'press' || !pays(e.tile)) return;
    if (late) presses[light]++;
    if (light === 0) drops.push(e.tile);
  });
  for (let block = 0; block < minutes * 2; block++) {
    late = block >= minutes;
    lab.clear();
    lab.deprive(0.4);
    light = block % 2;
    lab.show(light ? no : yes, [platform.x, platform.z - 4.6], 30);
    for (let k = 0; k < 30 / w.cfg.dt; k++) {
      w.step();
      drops.splice(0).forEach((tile) => {
        const [x, z] = w.terrain.tilePosition(tile);
        lab.food([x + 0.5, z + 0.3], 0.12);
        paid++;
      });
      if (late && k % 5 === 0)
        for (let n = 0; n < p.count; n++)
          if (p.mode[p.rows[n]] !== MODE.FLY && pays(w.terrain.tileAt(p.x[p.rows[n]], p.z[p.rows[n]])))
            onTile[light] += (5 * w.cfg.dt) / 60;
    }
  }
  off();
  return {
    yes: presses[0] / Math.max(1e-6, onTile[0]),
    no: presses[1] / Math.max(1e-6, onTile[1]),
    paid: paid / p.count,
  };
}

export interface CrowdResult {
  /** First visits of the observers to the light most demonstrators ate at, minus the other. */
  follow: number;
  /** Share of the feeding that took place at that light. */
  fed: number;
}

/**
 * Do observers follow the majority of a crowd that disagrees? Food lies at both lights, and before every trial each of
 * twenty demonstrators is put down at its own light, `share` of them at the first. Their learning and curiosity are
 * switched off, because only what they show matters here.
 */
export function runCrowd(seed: number, cfg: Partial<SimConfig> = {}, share = 0.65, trials = 12): CrowdResult {
  const [most, fewer] = roles(seed);
  const lab = new Lab(seed, { ...cfg, founders: 20 });
  lab.run(10);
  glassHouse(lab, 24);
  const w = lab.world;
  const p = w.pop;
  const elders = everyone(w, 1);
  elders.forEach((i) => {
    p.genes[i * NG + G.learnRate] = 0;
    p.genes[i * NG + G.curiosity] = 0;
  });
  const loyal = new Set(lab.rng.shuffle([...elders]).slice(0, Math.round(share * elders.length)));
  const side = lab.rng.next() < 0.5 ? 1 : -1;
  let here = 0;
  let all = 0;
  for (let t = 0; t < trials; t++) {
    const s = t % 2 ? side : -side;
    const at: Point[] = [
      [-1.4, 3 * s],
      [-1.4, -3 * s],
    ];
    lab.clear();
    lab.deprive();
    elders.forEach((i) => {
      const [x, z] = at[loyal.has(i) ? 0 : 1];
      p.x[i] = x + lab.rng.range(-1, 1);
      p.z[i] = z + lab.rng.range(-1, 1);
      p.y[i] = w.terrain.height(p.x[i], p.z[i]);
      p.mode[i] = MODE.WALK;
      p.goalU[i] = 0;
    });
    w.hash.rebuild(p);
    [most, fewer].forEach((spec, k) => {
      lab.show(spec, at[k], 25);
      lab.food([at[k][0] + 0.7, at[k][1]], 6);
    });
    for (let k = 0; k < 25 / w.cfg.dt; k++) {
      w.step();
      elders.forEach((i) => {
        if (p.mode[i] !== MODE.FEED || p.reward[i] <= 0) return;
        all++;
        if (p.z[i] * s > 0) here++;
      });
    }
    lab.clear();
    lab.run(10);
  }
  release(lab);
  return { follow: preference(lab, most, fewer, { spots: 4 }), fed: here / Math.max(1, all) };
}
