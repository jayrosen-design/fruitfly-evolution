import { describe, expect, it } from 'vitest';
import { BLUE_TRIANGLE } from '../src/simulation/communication/signals';
import { Laboratory } from '../src/simulation/laboratory';
import { cloneWorld, loadWorld, readHeader, saveWorld } from '../src/simulation/persistence/serialize';
import { World, type Command } from '../src/simulation/world';
import { fingerprint, small } from './helpers';

const SCRIPT: [number, Command][] = [
  [40, { do: 'signal', spec: BLUE_TRIANGLE, x: 3, z: 2, seconds: 25 }],
  [60, { do: 'fruit', kind: 'banana', x: -6, z: 4 }],
  [150, { do: 'pulse', pulses: 3, x: 0, z: 0 }],
  [300, { do: 'barrier', kind: 'glass' }],
  [420, { do: 'disturb', kind: 'rain' }],
  [600, { do: 'barrier', kind: 'none' }],
];
const play = (w: World, until: number) => {
  while (w.tick < until) {
    SCRIPT.filter(([t]) => t === w.tick).forEach(([, c]) => w.apply(c));
    w.step();
  }
  return w;
};

describe('determinism', () => {
  it('gives the same history for the same seed and commands', () => {
    expect(fingerprint(play(new World(small()), 1500))).toBe(fingerprint(play(new World(small()), 1500)));
  });

  it('gives another history for another seed', () => {
    expect(fingerprint(play(new World(small()), 300))).not.toBe(
      fingerprint(play(new World(small({ seed: 43 })), 300)),
    );
  });

  it('gives another history when one command is left out', () => {
    const silent = new World(small());
    silent.run(300);
    expect(fingerprint(play(new World(small()), 300))).not.toBe(fingerprint(silent));
  });

  it('continues identically after a save and a load at any moment', () => {
    const whole = play(new World(small()), 1800);
    [137, 610, 1203].forEach((cut) => {
      const { world } = loadWorld(saveWorld(play(new World(small()), cut)));
      expect(fingerprint(play(world, 1800)), `cut at tick ${cut}`).toBe(fingerprint(whole));
    });
  });

  it('keeps every column of the optional brain through a save and a load', () => {
    const cfg = small({
      sharedError: true,
      jointAttention: true,
      conformist: true,
      attentiveSignals: true,
      placeCues: true,
      crowd: 'majority',
    });
    const whole = play(new World(cfg), 1500);
    const { cueLearned, placeLink, crowdId } = whole.pop;
    expect([cueLearned, placeLink, crowdId].map((c) => c.some((v) => v !== 0))).toEqual([true, true, true]);
    const { world } = loadWorld(saveWorld(play(new World(cfg), 700)));
    expect(fingerprint(play(world, 1500))).toBe(fingerprint(whole));
  });

  it('repeats a stretch of history from a snapshot and the command log', () => {
    const w = play(new World(small()), 200);
    const snapshot = saveWorld(w);
    play(w, 900);
    const { world: again } = loadWorld(snapshot);
    while (again.tick < 900) {
      w.commandLog
        .filter((c) => c.tick === again.tick && c.tick >= 200)
        .forEach((c) => again.apply(c.command));
      again.step();
    }
    expect(fingerprint(again)).toBe(fingerprint(w));
  });

  it('is not changed by being measured', () => {
    const bare = play(new World(small()), 1500);
    const lab = new Laboratory(new World(small()));
    lab.world.watched.set(5, new Float32Array(64));
    while (lab.world.tick < 1500) {
      SCRIPT.filter(([t]) => t === lab.world.tick).forEach(([, c]) => lab.apply(c));
      lab.step();
    }
    expect(fingerprint(lab.world)).toBe(fingerprint(bare));
  });

  it('keeps observations and an unfinished lesson through a save', () => {
    const plan = { spec: BLUE_TRIANGLE, before: 2, pairings: 3, after: 2 };
    const one = new Laboratory(new World(small()));
    one.teach(plan);
    // Between the first two showings. One that is under way during a save is dropped, never half counted.
    one.run(520);
    expect(one.world.signals).toHaveLength(0);
    expect(one.world.cfg.autoFood).toBe(false);
    const two = Laboratory.load(one.save());
    expect(two.teaching).toEqual(one.teaching);
    [one, two].forEach((lab) => {
      while (lab.teaching) lab.step();
      lab.run(20);
    });
    expect(two.rosetta.data.human[0].presentations).toHaveLength(7);
    expect(two.rosetta.data.human).toEqual(one.rosetta.data.human);
    expect(fingerprint(two.world)).toBe(fingerprint(one.world));
    expect(two.world.cfg.autoFood, 'food supply is restored').toBe(true);
  });

  it('drops a showing that was under way during a save', () => {
    const one = new Laboratory(new World(small()));
    one.apply({ do: 'signal', spec: BLUE_TRIANGLE, x: 0, z: 0, seconds: 25 });
    one.run(100);
    const two = Laboratory.load(one.save());
    [one, two].forEach((lab) => lab.run(200));
    expect(one.rosetta.data.human[0].presentations).toHaveLength(1);
    expect(two.rosetta.data.human[0]?.presentations ?? []).toHaveLength(0);
  });

  it('assumes that anybody in an older save may have eaten in the light', () => {
    const one = new Laboratory(new World(small()));
    one.run(100);
    const { fedInLight, ...older } = one.rosetta.data;
    expect(fedInLight).toEqual([]);
    one.rosetta.data = older as typeof one.rosetta.data;
    const two = Laboratory.load(one.save());
    expect(two.rosetta.data.fedInLight).toHaveLength(two.world.pop.count);
  });

  it('branches into copies that are identical until one of them is changed', () => {
    const trunk = play(new World(small()), 500);
    const [a, b, c] = [cloneWorld(trunk), cloneWorld(trunk), cloneWorld(trunk)];
    c.apply({ do: 'set', key: 'communication', value: false });
    [a, b, c].forEach((w) => w.run(600));
    expect(fingerprint(a)).toBe(fingerprint(b));
    expect(fingerprint(c)).not.toBe(fingerprint(a));
    expect(trunk.tick).toBe(500);
  });

  it('refuses a file that is not a save', () => {
    expect(() =>
      readHeader(
        new TextEncoder().encode('{"not":"a save"}, and long enough to look at').buffer as ArrayBuffer,
      ),
    ).toThrow();
  });
});
