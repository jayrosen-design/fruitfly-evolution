import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODE } from '../src/simulation/agents/population';
import { maybeSignal } from '../src/simulation/communication/policy';
import { BLUE_TRIANGLE } from '../src/simulation/communication/signals';
import { runChain } from '../src/simulation/experiments/chain';
import { DEFAULT_CONFIG, roomFor, type SimConfig } from '../src/simulation/config';
import { NS, PRESS } from '../src/simulation/evolution/genome';
import { Laboratory } from '../src/simulation/laboratory';
import { consolidate, extinguish, reinforce } from '../src/simulation/learning/plasticity';
import { CROWD, shareOfCrowd } from '../src/simulation/memory/neighbours';
import { evokePlaces, headForPlace, rememberPlace } from '../src/simulation/memory/spatial';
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

  it('keeps the nearest neighbours when there are more than it has room for', () => {
    const w = new World(small({ founders: 120 }));
    w.run(200);
    w.hash.rebuild(w.pop);
    const r = new Rng(4);
    const room = new Int32Array(12);
    let crowded = 0;
    for (let q = 0; q < 60; q++) {
      const [x, z] = [r.range(-20, 20), r.range(-13, 13)];
      const gap = (i: number) => (w.pop.x[i] - x) ** 2 + (w.pop.z[i] - z) ** 2;
      const all = living(w)
        .filter((i) => gap(i) <= 36)
        .sort((a, b) => gap(a) - gap(b));
      const n = w.hash.near(w.pop, x, z, 6, room);
      if (all.length > 12) crowded++;
      expect([...room.slice(0, n)].sort((a, b) => a - b)).toEqual(all.slice(0, 12).sort((a, b) => a - b));
    }
    expect(crowded).toBeGreaterThan(10);
  });

  it('gives a larger population a larger floor and as much food each, and is then no more crowded', () => {
    const { width, depth, foodPerDay, founders } = DEFAULT_CONFIG;
    expect(roomFor(founders)).toEqual({ width, depth, foodPerDay });
    const company = (n: number, room = roomFor(n)) => {
      const w = new World({ ...DEFAULT_CONFIG, founders: n, maxAgents: 2 * n, ...room });
      w.run(100);
      const near = new Int32Array(200);
      const rows = living(w);
      return rows.reduce((s, i) => s + w.hash.near(w.pop, w.pop.x[i], w.pop.z[i], 3, near) - 1, 0) / n;
    };
    const usual = company(160);
    expect(company(640)).toBeLessThan(1.4 * usual);
    expect(company(640, roomFor(160))).toBeGreaterThan(2.5 * usual);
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

describe('journal', () => {
  it('knows which agents ate while a light was on, or soon after', () => {
    const lab = new Laboratory(new World(small()));
    const w = lab.world;
    const fed = new Set<number>();
    const away = new Set<number>();
    let lit = -Infinity;
    const run = (ticks: number) => {
      for (let t = 0; t < ticks; t++) {
        lab.step();
        if (w.signals.length) lit = w.time;
        const since = w.time - lit;
        if (since > 9 && since < 11) continue;
        living(w).forEach((i) => w.pop.reward[i] > 0 && (since <= 9 ? fed : away).add(w.pop.id[i]));
      }
    };
    run(900);
    expect(away.size).toBeGreaterThan(5);
    expect(lab.rosetta.data.fedInLight).toEqual([]);
    lab.apply({ do: 'signal', spec: BLUE_TRIANGLE, x: 3, z: 2, seconds: 25 });
    run(900);
    const here = living(w).map((i) => w.pop.id[i]);
    const noted = lab.rosetta.data.fedInLight;
    here.filter((id) => fed.has(id)).forEach((id) => expect(noted).toContain(id));
    const never = here.filter((id) => !noted.includes(id));
    expect(never.length).toBeGreaterThan(0);
    expect(never.some((id) => away.has(id))).toBe(true);
  });

  it('calls it an exchange only when many agents press more for the time they stand on the tile', () => {
    const found = (agents: number, presses: number) => {
      const lab = new Laboratory(new World(small({ platform: false })));
      const { data } = lab.discoveries;
      const stand = (id: number, tile: number, t: number, times: number) => {
        for (let k = 0; k < 20; k++) data.stays.push({ t, tile, id });
        for (let k = 0; k < times; k++) data.presses.push({ t, tile, id });
      };
      for (let id = 1; id <= 30; id++) stand(id, id % 9, -300, 2);
      for (let k = 0; k < 10; k++) data.answers.push({ t: -200, tile: 4 });
      for (let id = 101; id <= 100 + agents; id++) stand(id, 4, -100, presses);
      lab.run(1000);
      return lab.discoveries.has('reciprocal');
    };
    expect(found(30, 6)).toBe(true);
    expect(found(30, 2), 'drawn to the tile by food, but pressing no more than before').toBe(false);
    expect(found(1, 19), 'one eager agent').toBe(false);
  });

  it('finds no pattern in a few uses of a signal where hardly any were to be expected', () => {
    const found = (uses: number, usual: number) => {
      const lab = new Laboratory(new World(small({ platform: false, communication: false })));
      lab.rosetta.data.agent.forEach((a, k) => {
        a.count = 200;
        a.agents = Array.from({ length: 110 }, (_, n) => n);
        const here = k ? usual : uses;
        a.states = [0, 0, 0, 200 - here, here];
      });
      lab.run(1000);
      return lab.discoveries.has('agent-signal');
    };
    expect(found(60, 20)).toBe(true);
    expect(found(4, 0.3)).toBe(false);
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
    const errors = Array.from({ length: 12 }, () => reinforce(p, i, 1, 0.3, false));
    expect(p.wShort[o + 3]).toBeCloseTo(1 - 0.7 ** 12, 4);
    expect(p.wShort[o + 4]).toBe(0);
    errors.slice(1).forEach((e, k) => expect(e).toBeLessThan(errors[k]));
  });

  it('gives a new cue less credit when another already predicts the reward, if the error is shared', () => {
    const gain = (shared: boolean) => {
      const w = new World(small({ founders: 2 }));
      const p = w.pop;
      const i = p.rows[0];
      const o = i * p.K;
      for (let c = 0; c < p.k; c++) [p.trace[o + c], p.wShort[o + c]] = [1, 0.8];
      for (let c = p.k; c < 2 * p.k; c++) p.trace[o + c] = 1;
      reinforce(p, i, 1, 0.3, shared);
      return p.wShort[o + p.k];
    };
    expect(gain(false)).toBeCloseTo(0.3);
    expect(gain(true)).toBeCloseTo(0.06);
  });

  it('credits the light beside the eater with joint attention, and hardly the empty one', () => {
    const other = (jointAttention: boolean) =>
      runChain(1, { generations: 1, food: 1, cfg: { jointAttention } })[1];
    expect(other(true).minus).toBeLessThan(0.3 * other(false).minus);
    expect(other(true).plus).toBeGreaterThan(5 * other(true).minus);
  });

  it('remembers the last light of each neighbour, and no more neighbours than it can keep in mind', () => {
    const { pop: p } = new World(small({ founders: 1, crowd: 'majority' }));
    const i = p.rows[0];
    const [red, blue] = [0, 1].map((q) => Uint8Array.from({ length: p.k }, (_, n) => q * p.k + n));
    const seen = (neighbours: number[], cells: Uint8Array) =>
      neighbours.map((id) => shareOfCrowd(p, i, id, cells)).at(-1);
    expect(seen([1, 2, 3], red)).toBe(1);
    expect(seen([4], blue)).toBe(1 / 4);
    expect(seen([4, 4, 4], blue), 'one neighbour counts once').toBe(1 / 4);
    expect(seen([3], blue), 'a neighbour that moved').toBe(2 / 4);
    // Most cells are the same when a thing is seen from elsewhere.
    expect(
      shareOfCrowd(
        p,
        i,
        5,
        blue.map((c, n) => (n < 2 ? 99 + n : c)),
      ),
    ).toBe(3 / 5);
    expect(
      seen(
        Array.from({ length: CROWD }, (_, k) => 10 + k),
        red,
      ),
      'all others forgotten',
    ).toBe(1);
  });

  it('leaves the memory of neighbours off in a world saved before it existed', () => {
    const { crowd: _, ...older } = small();
    const w = new World(older as SimConfig);
    w.run(300);
    const today = new World(small());
    today.run(300);
    expect(w.pop.crowdId).toHaveLength(0);
    expect(w.pop.wShort).toEqual(today.pop.wShort);
  });

  it('brings to mind the place where food followed what is seen, and neither place for what was seen at both', () => {
    const w = new World(small({ founders: 1, placeCues: true }));
    const p = w.pop;
    const [i] = living(w);
    const sees = (...cells: number[]) => {
      p.trace.fill(0, i * p.K, (i + 1) * p.K);
      cells.forEach((c, n) => {
        p.trace[i * p.K + c] = 1;
        p.active[i * p.k + n] = c;
      });
    };
    const [left, right, both] = [0, 1, 2].map((q) => Array.from({ length: p.k }, (_, n) => q * p.k + n));
    [left, right].forEach((own, side) => {
      p.x[i] = side ? 7 : -7;
      p.z[i] = 0;
      for (let n = 0; n < 5; n++) {
        sees(...own, ...both);
        rememberPlace(p, i, 0.5, 1, w.rng);
      }
    });
    const recalled = (cells: number[]) => {
      p.placeCue.fill(0);
      p.goalU[i] = 0;
      sees(...cells);
      evokePlaces(p, i, 1);
      headForPlace(p, i, 1);
      return p.goalU[i] ? Math.sign(p.goalX[i]) : 0;
    };
    expect([left, right, both].map(recalled)).toEqual([-1, 1, 0]);
  });

  it('answers one light and not another once signals can depend on what was attended', () => {
    const presses = (attentiveSignals: boolean) => {
      const w = new World(small({ founders: 1, platform: true, attentiveSignals }));
      const p = w.pop;
      const [i] = living(w);
      [p.x[i], p.z[i]] = w.terrain.tilePosition(4);
      p.mode[i] = MODE.WALK;
      if (attentiveSignals) for (let n = 0; n < p.k; n++) p.cueLearned[(i * p.K + n) * NS + PRESS] = 1;
      return [0, 1].map((light) => {
        p.presses[i] = 0;
        for (let t = 0; t < 2000; t++) {
          p.energy[i] = 1;
          p.trace.fill(0, i * p.K, (i + 1) * p.K);
          for (let n = 0; n < p.k; n++) p.trace[i * p.K + light * p.k + n] = 1;
          maybeSignal(w, i);
        }
        return p.presses[i] / 2000;
      });
    };
    const [same, other] = presses(false);
    expect(Math.abs(same - other)).toBeLessThan(0.05);
    const [paid, unpaid] = presses(true);
    expect(paid - unpaid).toBeGreaterThan(0.2);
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
