import { MODE } from '../agents/population';
import { cloneWorld } from '../persistence/serialize';
import type { SimConfig } from '../config';
import { hypot } from '../hypot';
import { Lab, type Point } from './lab';
import { everyone, roles } from './levels';

/** Both lights appear in the middle. Which one it is says at which side the food lies. */
const MIDDLE: Point = [0, 0];
const SIDES: [Point, Point] = [
  [-7, 0],
  [7, 0],
];
const ON = 40;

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
      [
        [0, 0],
        [1.3, 0],
        [-1.3, 0],
        [0, 1.3],
        [0, -1.3],
      ].forEach(([x, z]) => lab.food([sides[k][0] + x, z], 5));
      lab.run(ON);
    });
  }
  lab.clear();
  lab.run(15);
  lab.deprive();
  lab.midway();
  const near = (x: number, z: number, at: Point, r: number) => hypot(x - at[0], z - at[1]) < r;
  const original = lab.world;
  const { places } = original.pop;
  const agents = everyone(original);
  const remembers = (i: number, at: Point) =>
    [0, 3].some((q) => places[i * 6 + q + 2] > 0.02 && near(places[i * 6 + q], places[i * 6 + q + 1], at, 3));
  const know = agents.filter((i) => sides.every((at) => remembers(i, at))).length / agents.length;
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

export interface ExchangeResult {
  /** Presses a minute that an agent on a tile makes while each light shows, in the second half. */
  yes: number;
  no: number;
  /** Paid presses for each agent, over the whole session. */
  paid: number;
}

/**
 * Can an agent learn to answer one light and not another? Two lights take turns beside the platform. Pressing any tile
 * pays while one of them shows. Level 12 asks the same with one tile and few paid presses, about one for every three
 * agents. Presses are counted for the time spent on tiles, because food draws agents to the platform.
 */
export function runExchange(seed: number, cfg: Partial<SimConfig> = {}, minutes = 150): ExchangeResult {
  const [yes, no] = roles(seed);
  const lab = new Lab(seed, { founders: 10, ...cfg, platform: true });
  lab.run(15);
  const w = lab.world;
  const p = w.pop;
  const { platform } = w.terrain;
  const drops: number[] = [];
  const presses = [0, 0];
  const onTile = [0, 0];
  let light = 0;
  let late = false;
  let paid = 0;
  const off = w.on((e) => {
    if (e.type !== 'press') return;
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
          if (p.mode[p.rows[n]] !== MODE.FLY && w.terrain.tileAt(p.x[p.rows[n]], p.z[p.rows[n]]) >= 0)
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
