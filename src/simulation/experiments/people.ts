import { signal, type SignalSpec } from '../communication/signals';
import { cloneWorld } from '../persistence/serialize';
import { Lab, type Point } from './lab';
import { preference, type Replicate } from './levels';

/**
 * Do agents tell people apart? Two scripted humans take turns showing a light. One always brings food and the other
 * does so in one showing of three. They differ in one respect only, which is what an agent would have to notice.
 */
export const TELLS = ['light', 'rhythm', 'place', 'hour', 'person'] as const;
export type Tell = (typeof TELLS)[number];

const TURNS = 12;
const ON = 25;
const RELIABLE = 1;
const UNRELIABLE = 1 / 3;

/** One turn: a light, with food beside it or not. */
function turn(lab: Lab, spec: SignalSpec, at: Point, food: boolean): void {
  lab.clear();
  lab.deprive();
  lab.show(spec, at, ON);
  if (food) lab.food([at[0] + 0.6, at[1]]);
  lab.run(ON);
}

/** Which of `TURNS` showings bring food, in random order. */
const schedule = (lab: Lab, share: number) =>
  lab.rng.shuffle(Array.from({ length: TURNS }, (_, t) => t < Math.round(share * TURNS)));

/** Let time pass until the light of the day is as asked for. */
function waitFor(lab: Lab, bright: boolean): void {
  while (bright ? lab.world.light < 0.8 : lab.world.light > 0.1) lab.run(1);
}

/** Preference for the first person over the second, when the first brings food in the share `a` of showings and the second in `b`. */
function visits(seed: number, tell: Exclude<Tell, 'person'>, a: number, b: number): number {
  const lab = new Lab(seed);
  lab.run(15);
  const first = seed % 2 === 0;
  const same = signal('triangle', 230);
  const looks: [SignalSpec, SignalSpec] =
    tell === 'light'
      ? [same, signal('square', 0)]
      : tell === 'rhythm'
        ? [
            { ...same, flashes: 1 },
            { ...same, flashes: 3 },
          ]
        : [same, same];
  const homes: [Point, Point] = [
    [-8, 0],
    [8, 0],
  ];
  // Who has which light, place or hour alternates between seeds.
  if (first) {
    looks.reverse();
    homes.reverse();
  }
  const food = [schedule(lab, a), schedule(lab, b)];
  const at = (who: number) => (tell === 'place' ? homes[who] : lab.spot());
  if (tell === 'hour') {
    // Four turns a visit, by day for one person and by night for the other.
    for (let t = 0; t < TURNS; t += 4) {
      [0, 1].forEach((k) => {
        const who = first ? 1 - k : k;
        waitFor(lab, k === 0);
        for (let q = t; q < t + 4; q++) turn(lab, same, at(who), food[who][q]);
      });
    }
  } else {
    for (let t = 0; t < TURNS; t++)
      lab.rng.shuffle([0, 1]).forEach((who) => turn(lab, looks[who], at(who), food[who][t]));
  }
  lab.clear();
  lab.run(10);
  lab.deprive();
  if (tell === 'hour') {
    const rate = [0, 1].map((who) => {
      const now = lab.world;
      lab.world = cloneWorld(now);
      waitFor(lab, first ? who === 1 : who === 0);
      lab.deprive();
      const r = lab.probe(same);
      lab.world = now;
      return r;
    });
    return rate[0] - rate[1];
  }
  if (tell !== 'place') return preference(lab, looks[0], looks[1]);
  lab.midway();
  return preference(lab, looks[0], looks[1], { at: homes });
}

/**
 * Each person has two unrelated lights and a place of their own, and at first both always bring food. Then the first
 * light of one person stops paying while that of the other goes on. If agents had put the lights of one person
 * together, they would now think less of that person's second light too, which has not been shown since.
 */
function bySource(seed: number, fails: boolean): Replicate {
  const lab = new Lab(seed);
  lab.run(15);
  const lights: [SignalSpec, SignalSpec][] = [
    [signal('triangle', 230), signal('ring', 60)],
    [signal('square', 0), signal('star', 120)],
  ];
  const homes: Point[] = [
    [-8, 0],
    [8, 0],
  ];
  if (seed % 2 === 0) lights.reverse();
  if (seed % 4 > 1) homes.reverse();
  for (let t = 0; t < TURNS; t++)
    lab.rng.shuffle([0, 1]).forEach((who) => turn(lab, lights[who][t % 2], homes[who], true));
  for (let t = 0; t < TURNS; t++)
    lab.rng.shuffle([0, 1]).forEach((who) => turn(lab, lights[who][0], homes[who], who === 0 || !fails));
  lab.clear();
  lab.run(10);
  lab.deprive();
  return {
    a: preference(lab, lights[0][1], lights[1][1]),
    b: preference(lab, lights[0][0], lights[1][0]),
  };
}

/** The same world and schedule with one reliable person, and with two who bring the same total equally often. */
export function runPeople(seed: number, tell: Tell): Replicate {
  if (tell === 'person') {
    const [real, control] = [bySource(seed, true), bySource(seed, false)];
    return {
      a: real.a,
      b: control.a,
      notes: { 'first light of the one who still pays, over the one who stopped': real.b - control.b },
    };
  }
  const even = (RELIABLE + UNRELIABLE) / 2;
  return { a: visits(seed, tell, RELIABLE, UNRELIABLE), b: visits(seed, tell, even, even) };
}
