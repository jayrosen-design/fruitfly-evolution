import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BLUE_TRIANGLE } from '../src/simulation/communication/signals';
import { consolidate, extinguish, reinforce } from '../src/simulation/learning/plasticity';
import { NF } from '../src/simulation/senses/features';
import { Rng } from '../src/simulation/rng';
import { World } from '../src/simulation/world';
import { living, small } from './helpers';

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory() ? sources(`${dir}/${f.name}`) : [`${dir}/${f.name}`],
  );

describe('engine', () => {
  it('imports nothing from the page, the renderer or any package', () => {
    const files = sources('src/simulation');
    expect(files.length).toBeGreaterThan(20);
    files.forEach((f) => {
      const text = readFileSync(f, 'utf8');
      [...text.matchAll(/from '([^']+)'/g)].forEach(([, from]) => {
        expect(from.startsWith('.'), `${f} imports ${from}`).toBe(true);
        expect(from, f).not.toMatch(
          /\/(rendering|components|store|workers|audio|app)\/|\/features\/|persistence\/db/,
        );
      });
      expect(text, f).not.toMatch(
        /(?<![.\w])(window|document|Math\.random|Date\.now|performance\.now|fetch)\b[.(]/,
      );
    });
  });

  it('finds the same neighbours as a search over everybody', () => {
    const w = new World(small({ founders: 120 }));
    w.run(200);
    w.hash.rebuild(w.pop);
    const r = new Rng(3);
    const found = new Int32Array(200);
    for (let q = 0; q < 60; q++) {
      const [x, z, reach] = [r.range(-20, 20), r.range(-13, 13), r.range(0.5, 6)];
      const n = w.hash.near(w.pop, x, z, reach, found);
      const all = living(w).filter((i) => (w.pop.x[i] - x) ** 2 + (w.pop.z[i] - z) ** 2 <= reach * reach);
      expect([...found.slice(0, n)].sort((a, b) => a - b)).toEqual(all);
    }
  });

  it('keeps agents inside the glass, above ground and within limits for a whole life', () => {
    const w = new World(small());
    for (let t = 0; t < 40; t++) {
      w.run(150);
      expect(w.pop.count).toBeLessThanOrEqual(w.cfg.maxAgents);
      living(w).forEach((i) => {
        const p = w.pop;
        [p.x[i], p.y[i], p.z[i], p.energy[i], p.heading[i]].forEach((v) =>
          expect(Number.isFinite(v)).toBe(true),
        );
        expect(Math.abs(p.x[i])).toBeLessThanOrEqual(w.cfg.width / 2);
        expect(Math.abs(p.z[i])).toBeLessThanOrEqual(w.cfg.depth / 2);
        expect(p.y[i]).toBeLessThanOrEqual(w.cfg.height);
      });
    }
  });

  it('lets nobody cross a wall', () => {
    const w = new World(small({ reproduction: false, mortality: false }));
    w.run(50);
    w.apply({ do: 'barrier', kind: 'glass' });
    const side = new Map(living(w).map((i) => [i, Math.sign(w.pop.x[i])]));
    w.run(1500);
    living(w).forEach((i) => expect(Math.sign(w.pop.x[i])).toBe(side.get(i)));
  });

  it('gives senses only physical quantities and no names for things', () => {
    const w = new World(small());
    const [a] = living(w);
    w.watched.set(w.pop.id[a], new Float32Array(NF));
    w.apply({ do: 'signal', spec: BLUE_TRIANGLE, x: w.pop.x[a] + 1, z: w.pop.z[a], seconds: 60 });
    w.run(200);
    const seen = w.watched.get(w.pop.id[a])!;
    expect(seen.some((v) => v > 0)).toBe(true);
    // The number of channels does not depend on how many kinds of thing the human can make.
    expect(seen).toHaveLength(NF);
  });
});

describe('learning rule', () => {
  const agent = () => {
    const w = new World(small());
    const [i] = living(w);
    const p = w.pop;
    p.trace.fill(0);
    p.wShort.fill(0);
    p.wLong.fill(0);
    return { p, i, o: i * p.K };
  };

  it('moves an eligible synapse toward the reward and leaves the others alone', () => {
    const { p, i, o } = agent();
    p.trace[o + 3] = 1;
    const errors = Array.from({ length: 12 }, () => reinforce(p, i, 1, 0.3));
    expect(p.wShort[o + 3]).toBeCloseTo(1 - 0.7 ** 12, 4);
    expect(p.wShort[o + 4]).toBe(0);
    errors.slice(1).forEach((e, k) => expect(e).toBeLessThan(errors[k]));
  });

  it('forgets short-term memory faster than what was consolidated', () => {
    const { p, i, o } = agent();
    p.wShort[o] = 1;
    p.wLong[o + 1] = 1;
    for (let t = 0; t < 800; t++) consolidate(p, i, 1, false, 1);
    expect(p.wShort[o]).toBeLessThan(0.1);
    expect(p.wLong[o + 1]).toBeGreaterThan(0.4);
    expect(p.wLong[o], 'part of the short-term memory was kept').toBeGreaterThan(0.01);
  });

  it('erodes the value of something that stops paying', () => {
    const { p, i, o } = agent();
    const cells = [...p.active.slice(i * p.k, i * p.k + p.k)];
    cells.forEach((c) => {
      p.wShort[o + c] = 1;
    });
    for (let n = 0; n < 10; n++) extinguish(p, i, 0.2);
    cells.forEach((c) => expect(p.wShort[o + c]).toBeLessThan(0.2));
  });
});
