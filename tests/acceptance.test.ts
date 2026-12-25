import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { valuesOf } from '../src/simulation/analytics/knowledge';
import { assess } from '../src/simulation/analytics/rosetta';
import { BLUE_TRIANGLE, signal } from '../src/simulation/communication/signals';
import { LAB_CONFIG } from '../src/simulation/config';
import { Lab } from '../src/simulation/experiments/lab';
import { EXPERIMENTS } from '../src/simulation/experiments/levels';
import { summarise } from '../src/simulation/experiments/report';
import { Laboratory } from '../src/simulation/laboratory';
import { cloneWorld } from '../src/simulation/persistence/serialize';
import { World } from '../src/simulation/world';
import { fingerprint, living, small } from './helpers';

/** The acceptance criteria of the specification, in its order. Criterion 10, screen sizes, is in scripts/e2e.mjs. */
const mean = (a: ArrayLike<number>) => Array.from(a).reduce((s, v) => s + v, 0) / a.length;
const trained = (seed: number, change: Partial<typeof LAB_CONFIG> = {}) => {
  const lab = new Lab(seed, change);
  lab.deprive();
  for (let n = 0; n < 12; n++) {
    const at = lab.spot();
    lab.show(BLUE_TRIANGLE, at, 25);
    lab.food([at[0] + 0.7, at[1]]);
    lab.run(25);
    lab.clear();
    lab.deprive();
    lab.run(5);
  }
  return lab;
};

describe('acceptance', () => {
  it('1. agents live, feed and breed with nobody in control', () => {
    const w = new World(small());
    w.run(240 * 10 * 4);
    expect(w.commandLog).toHaveLength(0);
    expect(w.pop.count).toBeGreaterThan(20);
    expect(w.totals.births).toBeGreaterThan(5);
    // Everyone alive now was born here or has lasted ten days, and none of them was fed by hand.
    expect(living(w).filter((i) => w.pop.meals[i] > 0).length / w.pop.count).toBeGreaterThan(0.5);
    expect(new Set(living(w).map((i) => w.pop.mode[i])).size).toBeGreaterThan(1);
  });

  it('2. agents with the same genes come to differ through experience', () => {
    const w = new World({ ...LAB_CONFIG, founders: 0, seed: 7 });
    const donor = new World({ ...LAB_CONFIG, seed: 7 });
    const genome = donor.pop.readGenome(living(donor)[0]);
    const [a, b] = [w.spawn(genome, -3, 0), w.spawn(genome, 9, 6)];
    // Without the wall the second twin finds the same light and sugar, and learns the same thing.
    w.apply({ do: 'barrier', kind: 'opaque' });
    expect([...w.pop.readGenome(a)]).toEqual([...w.pop.readGenome(b)]);
    for (let n = 0; n < 10; n++) {
      w.apply({ do: 'signal', spec: BLUE_TRIANGLE, x: w.pop.x[a], z: w.pop.z[a], seconds: 15 });
      w.apply({ do: 'fruit', kind: 'drop', x: w.pop.x[a] + 0.4, z: w.pop.z[a], mass: 3 });
      w.pop.energy[a] = 0.4;
      w.run(150);
      w.apply({ do: 'removeFruit' });
    }
    const value = valuesOf(w, BLUE_TRIANGLE);
    const rows = living(w);
    expect(value[rows.indexOf(a)] - value[rows.indexOf(b)]).toBeGreaterThan(0.1);
  });

  it('3. agents learn to value a light that meant nothing to them', () => {
    const before = valuesOf(new World({ ...LAB_CONFIG, seed: 2100 }), BLUE_TRIANGLE);
    expect(Math.max(...before.map(Math.abs))).toBe(0);
    const { world } = trained(2100);
    expect(mean(valuesOf(world, BLUE_TRIANGLE))).toBeGreaterThan(0.2);
    const blocked = trained(2100, { learning: false });
    expect(mean(valuesOf(blocked.world, BLUE_TRIANGLE)), 'without learning').toBe(0);
  });

  it('4. trained worlds beat worlds with the same lights and food at unrelated times', () => {
    const e = EXPERIMENTS.find((q) => q.id === 'association')!;
    const seeds = [2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008];
    const r = summarise(
      e.id,
      seeds,
      seeds.map((s) => e.run(s)),
    );
    expect(r.verdict).toBe('supported');
    expect(r.ci[0]).toBeGreaterThan(0);
  });

  it('5. what was learned survives saving and loading', () => {
    const { world } = trained(2200);
    const copy = cloneWorld(world);
    expect([...valuesOf(copy, BLUE_TRIANGLE)]).toEqual([...valuesOf(world, BLUE_TRIANGLE)]);
    expect(mean(valuesOf(copy, BLUE_TRIANGLE)), 'there was something to keep').toBeGreaterThan(0.2);
    const reach = (w: World) => {
      const lab = new Lab(2200, {}, w);
      // Agents rest after a meal, and hardly respond to anything for about twenty seconds.
      lab.run(40);
      lab.deprive();
      const at = lab.spot();
      lab.show(BLUE_TRIANGLE, at, 25);
      return lab.reach(at, 25);
    };
    const [a, b] = [world, copy].map(reach);
    expect(b).toBe(a);
    // One world is too few to compare with untrained agents. Criterion 4 does that in eight.
    expect(b).toBeGreaterThan(0);
  });

  it('6. every signal an agent makes is observed and recorded', () => {
    const lab = new Laboratory(new World(small()));
    let made = 0;
    lab.world.on((e) => e.type === 'signal' && made++);
    lab.run(4000);
    expect(made).toBeGreaterThan(50);
    const recorded = lab.rosetta.data.agent.reduce((s, a) => s + a.count, 0);
    const presses = lab.rosetta.data.tiles.reduce((s, t) => s + t.presses, 0);
    expect([made, made - presses]).toContain(recorded);
    const producers = living(lab.world).reduce((s, i) => s + lab.world.pop.signals[i], 0);
    expect(producers).toBeGreaterThan(0);
  });

  it('7. the dictionary reports what was measured, including nothing', () => {
    const lesson = (learning: boolean) => {
      const lab = new Laboratory(new World(small({ seed: 2300, founders: 120, learning })));
      lab.teach({ spec: BLUE_TRIANGLE, before: 5, pairings: 12, after: 6 });
      while (lab.teaching) lab.step();
      lab.run(20);
      const { human } = lab.rosetta.data;
      return { human, a: assess(human[0], human) };
    };
    const yes = lesson(true);
    // Recount the headline number from the raw showings.
    const first = yes.human[0].presentations.find((q) => q.food)!.t;
    const tests = yes.human[0].presentations.filter((q) => !q.food && q.t > first);
    const sum = (k: 'reached' | 'watched' | 'sham') => tests.reduce((s, q) => s + q[k], 0);
    expect(yes.a.response).toBeCloseTo(sum('reached') / sum('watched'), 10);
    expect(yes.a.baseline).toBeCloseTo(sum('sham') / sum('watched'), 10);
    expect(yes.a.response).toBeGreaterThan(yes.a.baseline);
    const no = lesson(false);
    expect(no.a.status).not.toMatch(/association/);
    expect(no.a.response - no.a.baseline).toBeLessThan(yes.a.response - yes.a.baseline);
  });

  it('8. it runs without a screen', () => {
    expect(typeof globalThis.document).toBe('undefined');
    const w = new World(small());
    w.run(50);
    expect(w.tick).toBe(50);
  });

  it('9. one save becomes two histories', () => {
    const w = new World(small());
    w.run(600);
    const [a, b] = [cloneWorld(w), cloneWorld(w)];
    b.apply({ do: 'tune', key: 'foodPerDay', value: 0 });
    [a, b].forEach((q) => q.run(3000));
    expect(fingerprint(a)).not.toBe(fingerprint(b));
    expect(b.fruit.length).toBeLessThan(a.fruit.length);
  });

  it('11. nothing in the source calls out to a service', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
        f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`],
      );
    files('src').forEach((f) => {
      const text = readFileSync(f, 'utf8').replaceAll('http://www.w3.org', '');
      expect(text, f).not.toMatch(/https?:\/\/|XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
      if (!f.endsWith('service-worker.js')) expect(text, f).not.toMatch(/\bfetch\(/);
    });
  });

  it('12. no finding about learning or culture appears in a world where neither can happen', () => {
    const lab = new Laboratory(
      new World(
        small({
          learning: false,
          socialLearning: false,
          communication: false,
          founders: 120,
          maxAgents: 240,
          foodPerDay: 140,
        }),
      ),
    );
    const other = signal('star', 60);
    for (let n = 0; n < 24; n++) {
      lab.apply({
        do: 'signal',
        spec: n % 2 ? other : BLUE_TRIANGLE,
        x: (n % 5) * 5 - 10,
        z: (n % 3) * 6 - 6,
        seconds: 25,
      });
      if (n % 2) lab.apply({ do: 'fruit', kind: 'drop', x: (n % 5) * 5 - 9.3, z: (n % 3) * 6 - 6 });
      lab.run(370);
    }
    const kinds = lab.discoveries.data.found.map((d) => d.kind);
    kinds.forEach((k) => expect(['group-movement', 'gathering']).toContain(k));
  });
});
