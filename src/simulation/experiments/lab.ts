import { MODE } from '../agents/population';
import type { SignalSpec } from '../communication/signals';
import { LAB_CONFIG, type SimConfig } from '../config';
import { hypot } from '../hypot';
import { cloneWorld } from '../persistence/serialize';
import { Rng } from '../rng';
import { World } from '../world';

export type Point = [number, number];
/** An agent has approached a point once it comes this close, having started at least START away. */
export const REACH = 2.4;
export const START = 4.5;

/** The settings that belong to the agents and not to the place they live in. */
const brainOf = ({
  kcCount,
  kcActive,
  hidden,
  sharedError,
  jointAttention,
  conformist,
  crowd,
  attentiveSignals,
  placeCues,
}: SimConfig) => ({
  kcCount,
  kcActive,
  hidden,
  sharedError,
  jointAttention,
  conformist,
  crowd,
  attentiveSignals,
  placeCues,
});

/** Move agents, with everything they have learned, into a new world. */
export function transplant(from: World, rows: number[], cfg: SimConfig): World {
  const { seed, brainSeed } = from.cfg;
  const w = new World(
    {
      ...cfg,
      ...brainOf(from.cfg),
      brainSeed: brainSeed ?? seed,
      maxAgents: Math.max(cfg.maxAgents, rows.length),
    },
    false,
  );
  settle(from, rows, w);
  w.pop.nextId = from.pop.nextId;
  return w;
}

/** Copy agents, with everything they have learned, to random places in another world with the same kind of brain. */
export function settle(from: World, rows: number[], w: World): number[] {
  const p = w.pop;
  const { cfg } = w;
  const settled = rows.map((r) => {
    const i = p.claim();
    Object.entries(from.pop.columns).forEach(([name, c]) => {
      const n = c.length / from.pop.cap;
      p.columns[name].set(c.subarray(r * n, r * n + n), i * n);
    });
    p.x[i] = w.rng.range(-cfg.width / 2 + 1, cfg.width / 2 - 1);
    p.z[i] = w.rng.range(-cfg.depth / 2 + 1, cfg.depth / 2 - 1);
    p.y[i] = w.terrain.height(p.x[i], p.z[i]);
    [p.goalU, p.startle, p.vibLevel, p.vibPulses, p.mode, p.speed, p.climb].forEach((c) =>
      c.fill(0, i, i + 1),
    );
    [p.lastReward, p.lastObserved, p.vibTime, p.lastEmissionTime].forEach((c) => c.fill(-1e6, i, i + 1));
    p.lastLook[i] = 0;
    p.foodRow[i] = -1;
    // Remembered places belong to the world left behind.
    p.places.fill(0, i * 6, i * 6 + 6);
    return i;
  });
  w.hash.rebuild(p);
  return settled;
}

/** A bench arena with the procedures the experiments share. Its own generator makes the design decisions. */
export class Lab {
  world: World;
  readonly rng: Rng;

  constructor(
    readonly seed: number,
    overrides: Partial<SimConfig> = {},
    world?: World,
  ) {
    this.world = world ?? new World({ ...LAB_CONFIG, ...overrides, seed });
    this.rng = new Rng(seed ^ 0x1abe);
  }

  /**
   * A bench copy of up to `n` agents drawn from a running terrarium. Replicates made this way share their agents, so
   * they measure this one population and do not stand for populations in general.
   */
  static from(source: World, seed: number, overrides: Partial<SimConfig> = {}, n = 48): Lab {
    const rows = new Rng(seed ^ 0x5a5a).shuffle([...source.pop.rows.slice(0, source.pop.count)]).slice(0, n);
    return new Lab(seed, {}, transplant(source, rows, { ...LAB_CONFIG, ...overrides, seed }));
  }

  /** A random spot away from the walls, from the platform and from `avoid`. */
  spot(avoid: Point[] = [], gap = 8): Point {
    const { width, depth } = this.world.cfg;
    for (let tries = 0; ; tries++) {
      const q: Point = [
        this.rng.range(-width / 2 + 3, width / 2 - 3),
        this.rng.range(-depth / 2 + 3, depth / 2 - 3),
      ];
      const { platform } = this.world.terrain;
      const slack = tries > 60 ? 0.5 : 1;
      if (hypot(q[0] - platform.x, q[1] - platform.z) < 5 * slack) continue;
      if (avoid.every((a) => hypot(a[0] - q[0], a[1] - q[1]) > gap * slack)) return q;
      if (tries > 200) return q;
    }
  }

  run(seconds: number): void {
    this.world.run(Math.round(seconds / this.world.cfg.dt));
  }

  show(spec: SignalSpec, [x, z]: Point, seconds: number): void {
    this.world.apply({ do: 'signal', spec, x, z, seconds });
  }

  food([x, z]: Point, mass = 5): void {
    this.world.apply({ do: 'fruit', kind: 'drop', x, z, mass });
  }

  /** Five drops, close enough together to be remembered as one place. */
  heap([x, z]: Point, mass = 5): void {
    [
      [0, 0],
      [1.3, 0],
      [-1.3, 0],
      [0, 1.3],
      [0, -1.3],
    ].forEach(([dx, dz]) => this.food([x + dx, z + dz], mass));
  }

  clear(): void {
    this.world.apply({ do: 'removeFruit' });
    this.world.apply({ do: 'hideSignals' });
  }

  /** Standardise hunger, as food deprivation does before a conditioning trial. */
  deprive(energy = 0.45): void {
    const p = this.world.pop;
    for (let n = 0; n < p.count; n++) p.energy[p.rows[n]] = energy;
  }

  /**
   * Put every agent near the middle line, at the same distance from both ends. Agents rest where they last ate, so a
   * test between two known places would otherwise begin with many of them already at one.
   */
  midway(): void {
    const { pop: p, terrain, hash } = this.world;
    for (let n = 0; n < p.count; n++) {
      const i = p.rows[n];
      p.x[i] = this.rng.range(-2, 2);
      p.z[i] = this.rng.range(-8, 8);
      p.y[i] = terrain.height(p.x[i], p.z[i]);
      p.mode[i] = MODE.WALK;
      p.goalU[i] = 0;
    }
    hash.rebuild(p);
  }

  /** Fraction of eligible agents that reach `at` within `seconds`. `tag` restricts who is counted. */
  reach(at: Point, seconds: number, tag?: number): number {
    const w = this.world;
    const p = w.pop;
    const start = [...p.rows.slice(0, p.count)].filter(
      (i) => hypot(p.x[i] - at[0], p.z[i] - at[1]) > START && (tag === undefined || p.tag[i] === tag),
    );
    const there = new Set<number>();
    for (let t = 0; t < seconds / w.cfg.dt; t++) {
      w.step();
      start.forEach((i) => {
        if (p.mode[i] !== MODE.FLY && hypot(p.x[i] - at[0], p.z[i] - at[1]) < REACH) there.add(i);
      });
    }
    return start.length ? there.size / start.length : 0;
  }

  /**
   * Approach to an unrewarded signal, minus approach to the same empty spots in an exact copy of the world in which
   * the signal is never shown. The copy removes chance visits, crowding and position effects. Averaged over `spots`
   * unfamiliar places. The world itself is left as it was before the test.
   */
  probe(
    spec: SignalSpec,
    { seconds = 30, spots = 3, tag }: { seconds?: number; spots?: number; tag?: number } = {},
  ): number {
    const original = this.world;
    let sum = 0;
    for (let s = 0; s < spots; s++) {
      const at = this.spot();
      this.world = cloneWorld(original);
      this.show(spec, at, seconds);
      sum += this.reach(at, seconds, tag);
      this.world = cloneWorld(original);
      sum -= this.reach(at, seconds, tag);
    }
    this.world = original;
    return sum / spots;
  }

  /**
   * `trials` blocks, each with a signal period and an equally long period without it. When paired, food lies at the
   * signal while it shows. Otherwise its period and place are drawn at random, independently of the signal, so both
   * groups see the same signals and the same amount of food and differ only in contingency (Rescorla 1967).
   */
  train(
    spec: SignalSpec,
    {
      paired,
      trials = 12,
      on = 25,
      decoy,
    }: { paired: boolean; trials?: number; on?: number; decoy?: SignalSpec },
  ): void {
    for (let t = 0; t < trials; t++) {
      const at = this.spot();
      const elsewhere = this.spot([at], 6);
      const period = this.rng.int(2);
      for (let half = 0; half < 2; half++) {
        this.clear();
        this.deprive();
        if (half === 0) {
          this.show(spec, at, on);
          if (paired) this.food([at[0] + 0.6, at[1]]);
        } else if (decoy) this.show(decoy, elsewhere, on);
        if (!paired && half === period) this.food(this.spot());
        this.run(on);
      }
    }
    this.clear();
    this.run(10);
  }
}
