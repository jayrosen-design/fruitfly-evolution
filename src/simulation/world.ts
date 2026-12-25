import { hypot } from './hypot';
import { LOG, MODE, Population } from './agents/population';
import { maybeSignal, reinforceSignals, smellSignals, vibrate } from './communication/policy';
import type { HumanSignal, SignalSpec } from './communication/signals';
import type { BarrierKind, SimConfig } from './config';
import { ChemicalFields } from './environment/fields';
import {
  FRUIT_KINDS,
  fruitRadius,
  odour,
  ripeness,
  taste,
  type Fruit,
  type FruitKind,
} from './environment/fruit';
import { Terrain } from './environment/terrain';
import { founderGenome, G, inherit, NC, NG, NI, NS } from './evolution/genome';
import { consolidate, reinforce } from './learning/plasticity';
import { recallPlace, rememberPlace } from './memory/spatial';
import { runController } from './neural/controller';
import { KenyonLayer } from './neural/mushroomBody';
import { fruitAt, move } from './physics/motion';
import { SpatialHash } from './physics/spatialHash';
import { Rng } from './rng';
import { attend } from './senses/attention';

export type Disturbance = 'drought' | 'bloom' | 'cold' | 'heat' | 'rain' | 'tap';

/** Everything the human or an experiment can do. Commands are logged with their tick so a run can be replayed. */
export type Command =
  | { do: 'fruit'; kind: FruitKind; x: number; z: number; mass?: number; ripe?: number }
  | { do: 'removeFruit'; id?: number }
  | { do: 'signal'; spec: SignalSpec; x: number; z: number; seconds: number }
  | { do: 'hideSignals' }
  | { do: 'pulse'; pulses: number; x: number; z: number }
  | { do: 'barrier'; kind: BarrierKind }
  | { do: 'disturb'; kind: Disturbance }
  | {
      do: 'set';
      key: 'learning' | 'socialLearning' | 'communication' | 'autoFood' | 'reproduction' | 'mortality';
      value: boolean;
    }
  | { do: 'tune'; key: 'memorySpan' | 'foodPerDay' | 'mutation'; value: number };

export type SimEvent =
  | { type: 'signal'; id: number; signal: number; state: number; x: number; z: number }
  | { type: 'press'; id: number; tile: number; x: number; z: number }
  | { type: 'respond'; id: number; source: number; signal: number; x: number; z: number }
  | { type: 'meal'; id: number; fruit: number; x: number; z: number }
  | { type: 'birth'; id: number; a: number; b: number; generation: number; side: number }
  | { type: 'death'; id: number; age: number; cause: 'age' | 'starved'; generation: number }
  | { type: 'command'; command: Command; signalId?: number };

export interface Slow {
  light: number;
  metabolicRate: number;
  footprint: { x: number; z: number; r: number }[];
}

export interface Egg {
  x: number;
  z: number;
  hatch: number;
  a: number;
  b: number;
  generation: number;
  genome: Float32Array;
}

/** Seconds over which the learning response to a continuing reward adapts. */
const ADAPTATION = 2.5;

const probe = new Float32Array(3);
const close = new Int32Array(24);

/**
 * The headless simulation. It knows nothing about rendering, workers or storage: construct it, call `step()`, read
 * its columns. Same configuration, same commands at the same ticks and same JavaScript engine give the same history.
 */
export class World {
  readonly cfg: SimConfig;
  tick = 0;
  time = 0;
  readonly pop: Population;
  readonly rng: Rng;
  /** Weather and fruit draw from their own stream, so branches that differ in behaviour share an environment. */
  readonly envRng: Rng;
  readonly terrain: Terrain;
  readonly fields: ChemicalFields;
  readonly hash: SpatialHash;
  readonly kenyon: KenyonLayer;
  fruit: Fruit[] = [];
  signals: HumanSignal[] = [];
  eggs: Egg[] = [];
  readonly tileLit = new Float64Array(9);
  nextEntity = 1;
  disturbances: { kind: Disturbance; until: number }[] = [];
  readonly totals = { births: 0, deaths: 0, starved: 0, fruit: 0, maxGeneration: 0 };
  commandLog: { tick: number; command: Command }[] = [];
  light = 1;
  metabolicRate = 1;
  /** Agents under observation, with the last feature vector each attended to. Written for display and never read here. */
  readonly watched = new Map<number, Float32Array>();
  private listeners: ((e: SimEvent) => void)[] = [];

  /** The fruit as the ground was last shaped around it. */
  private footprint: Slow['footprint'] = [];

  constructor(cfg: SimConfig, populate = true) {
    this.cfg = { ...cfg };
    this.pop = new Population(cfg);
    this.rng = new Rng(cfg.seed);
    this.envRng = new Rng(cfg.seed ^ 0x3c6ef372);
    this.terrain = new Terrain(cfg);
    this.fields = new ChemicalFields(cfg.width, cfg.depth);
    this.hash = new SpatialHash(cfg.width, cfg.depth, cfg.maxAgents);
    this.kenyon = new KenyonLayer(cfg.kcCount, this.pop.k, cfg.brainSeed ?? cfg.seed);
    this.updateClimate();
    if (!populate) return;
    for (let n = 0; n < cfg.founders; n++) this.addFounder();
    if (cfg.autoFood)
      for (let n = 0; n < Math.round(cfg.foodPerDay / 20); n++) this.growFruit(this.envRng.range(0.1, 0.6));
    this.hash.rebuild(this.pop);
  }

  on(fn: (e: SimEvent) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((q) => q !== fn);
    };
  }

  emit(e: SimEvent): void {
    this.listeners.forEach((fn) => fn(e));
  }

  /** Days since the start; the fraction is the time of day, with 0 at dawn. */
  get day(): number {
    return this.time / this.cfg.dayLength;
  }

  // ---------- population ----------

  addFounder(tag = 0, x?: number, z?: number): number {
    const { cfg, rng, pop } = this;
    const i = this.spawn(
      founderGenome(cfg.hidden, rng),
      x ?? rng.range(-cfg.width / 2 + 1, cfg.width / 2 - 1),
      z ?? rng.range(-cfg.depth / 2 + 1, cfg.depth / 2 - 1),
    );
    if (i < 0) return i;
    pop.tag[i] = tag;
    if (cfg.mortality) pop.age[i] = rng.range(0, cfg.lifespanDays * 0.55) * cfg.dayLength;
    return i;
  }

  /** Place an agent with a given genome and a blank memory. */
  spawn(genome: Float32Array, x: number, z: number): number {
    const p = this.pop;
    const i = p.claim();
    if (i < 0) return i;
    p.writeGenome(i, genome);
    p.x[i] = x;
    p.z[i] = z;
    p.y[i] = this.terrain.height(x, z);
    p.heading[i] = this.rng.range(-Math.PI, Math.PI);
    p.energy[i] = this.rng.range(0.55, 0.8);
    p.health[i] = 1;
    p.fatigue[i] = this.rng.range(0, 0.4);
    p.lastReward[i] = -1e6;
    p.lastBrood[i] = this.time;
    p.lastObserved[i] = -1e6;
    p.vibTime[i] = -1e6;
    p.lastEmissionTime[i] = -1e6;
    p.lastLook[i] = this.time;
    p.foodRow[i] = -1;
    p.homeSide[i] = x < 0 ? 0 : 1;
    p.policyTimer[i] = this.rng.next();
    p.note(i, this.time, LOG.HATCHED, 0);
    return i;
  }

  remove(i: number): void {
    this.pop.release(i);
  }

  private die(i: number, cause: 'age' | 'starved'): void {
    const p = this.pop;
    this.totals.deaths++;
    if (cause === 'starved') this.totals.starved++;
    this.emit({ type: 'death', id: p.id[i], age: p.age[i], cause, generation: p.generation[i] });
    p.release(i);
  }

  /** Ageing, laying and memory upkeep, once a second for each agent. */
  private live(i: number): void {
    const { cfg, pop: p, rng } = this;
    consolidate(p, i, 1, p.mode[i] === MODE.REST, cfg.memorySpan);
    if (cfg.mortality) {
      const life = cfg.lifespanDays * cfg.dayLength;
      if (p.health[i] <= 0) return this.die(i, 'starved');
      if (rng.next() < (5 / life) * (p.age[i] / life) ** 4) return this.die(i, 'age');
    }
    if (!cfg.reproduction || p.energy[i] < 0.85 || p.age[i] < 1.2 * cfg.dayLength) return undefined;
    if (this.time - p.lastBrood[i] < 0.9 * cfg.dayLength || p.count + this.eggs.length >= cfg.maxAgents)
      return undefined;
    if (rng.next() > 0.03) return undefined;
    const m = this.hash.near(p, p.x[i], p.z[i], 3, close);
    let mate = -1;
    for (let q = 0; q < m; q++) {
      const j = close[q];
      if (j !== i && p.age[j] > 1.2 * cfg.dayLength && p.energy[j] > 0.5 && (mate < 0 || rng.next() < 0.4))
        mate = j;
    }
    if (mate < 0 || (cfg.barrier !== 'none' && p.x[i] * p.x[mate] < 0)) return undefined;
    p.lastBrood[i] = this.time;
    p.energy[i] -= 0.4;
    this.eggs.push({
      x: p.x[i],
      z: p.z[i],
      hatch: this.time + cfg.dayLength * rng.range(0.7, 0.9),
      a: p.id[i],
      b: p.id[mate],
      generation: Math.max(p.generation[i], p.generation[mate]) + 1,
      genome: inherit(p.readGenome(i), p.readGenome(mate), cfg.mutation, rng),
    });
    p.note(i, this.time, LOG.PARENT, p.id[mate]);
    return undefined;
  }

  private hatch(): void {
    const due = this.eggs.filter((e) => e.hatch <= this.time);
    if (!due.length) return;
    this.eggs = this.eggs.filter((e) => e.hatch > this.time);
    due.forEach((e) => {
      const i = this.spawn(e.genome, e.x, e.z);
      if (i < 0) return;
      const p = this.pop;
      p.parentA[i] = e.a;
      p.parentB[i] = e.b;
      p.generation[i] = e.generation;
      p.energy[i] = 0.55;
      this.totals.births++;
      this.totals.maxGeneration = Math.max(this.totals.maxGeneration, e.generation);
      this.emit({
        type: 'birth',
        id: p.id[i],
        a: e.a,
        b: e.b,
        generation: e.generation,
        side: p.homeSide[i],
      });
    });
  }

  // ---------- environment ----------

  disturbed(kind: Disturbance): boolean {
    return this.disturbances.some((d) => d.kind === kind);
  }

  private updateClimate(): void {
    const { cfg } = this;
    const sun = Math.sin(2 * Math.PI * this.day) * 1.6 + 0.55;
    this.light = Math.max(0.04, Math.min(1, sun)) * (this.disturbed('rain') ? 0.6 : 1);
    const season = Math.sin((2 * Math.PI * this.day) / cfg.yearDays);
    this.metabolicRate =
      1 + 0.15 * season + (this.disturbed('heat') ? 0.35 : 0) - (this.disturbed('cold') ? 0.25 : 0);
  }

  /** Multiplier on fruit supply: seasons, drought and bloom. */
  get fertility(): number {
    const season = 1 + 0.35 * Math.sin((2 * Math.PI * this.day) / this.cfg.yearDays);
    return season * (this.disturbed('drought') ? 0.25 : 1) * (this.disturbed('bloom') ? 2.2 : 1);
  }

  private growFruit(ripe = 0): void {
    const { cfg, envRng: r } = this;
    const kind = FRUIT_KINDS[r.int(5)];
    let x = 0;
    let z = 0;
    for (let tries = 0; tries < 12; tries++) {
      x = r.range(-cfg.width / 2 + 2.5, cfg.width / 2 - 2.5);
      z = r.range(-cfg.depth / 2 + 2.5, cfg.depth / 2 - 2.5);
      const clear = [...this.fruit, ...this.terrain.landmarks].every(
        (o) => hypot(o.x - x, o.z - z) > o.r + 2,
      );
      if (clear && hypot(x - this.terrain.platform.x, z - this.terrain.platform.z) > 5.5) break;
    }
    this.addFruit(kind, x, z, r.range(8, 18) * (kind === 'grape' ? 0.45 : 1), ripe, false);
  }

  addFruit(kind: FruitKind, x: number, z: number, mass: number, ripe: number, fromHuman: boolean): Fruit {
    const span = kind === 'drop' ? 1e9 : this.cfg.dayLength * 3;
    const f: Fruit = {
      id: this.nextEntity++,
      kind,
      x,
      z,
      mass,
      mass0: mass,
      r: fruitRadius(kind, mass, mass),
      age: ripe * span,
      span,
      turn: this.envRng.next() * 6.283,
      fromHuman,
    };
    this.fruit.push(f);
    this.totals.fruit += mass;
    this.fruitChanged();
    return f;
  }

  private fruitChanged(): void {
    this.footprint = this.fruit.map(({ x, z, r }) => ({ x, z, r }));
    this.terrain.rebuild(this.footprint);
  }

  private tendFruit(dt: number): void {
    const { cfg } = this;
    const before = this.fruit.length;
    this.fruit.forEach((f) => {
      f.age += dt * this.metabolicRate;
      this.fields.add(0, f.x, f.z, odour(f) * dt * 1.1);
    });
    this.fruit = this.fruit.filter((f) => f.mass > 0.02 && ripeness(f) < 1);
    if (this.fruit.length !== before || this.tick % 100 === 0) this.fruitChanged();
    if (cfg.autoFood && this.envRng.next() < ((cfg.foodPerDay * this.fertility) / 11.5 / cfg.dayLength) * dt)
      this.growFruit();
  }

  // ---------- commands ----------

  apply(command: Command): void {
    this.commandLog.push({ tick: this.tick, command });
    let signalId: number | undefined;
    switch (command.do) {
      case 'fruit':
        this.addFruit(
          command.kind,
          command.x,
          command.z,
          command.mass ?? (command.kind === 'drop' ? 3 : 12),
          command.ripe ?? 0.35,
          true,
        );
        break;
      case 'removeFruit':
        this.fruit = command.id === undefined ? [] : this.fruit.filter((f) => f.id !== command.id);
        this.fruitChanged();
        break;
      case 'signal':
        signalId = this.nextEntity++;
        this.signals.push({
          id: signalId,
          spec: command.spec,
          x: command.x,
          z: command.z,
          born: this.time,
          until: this.time + command.seconds,
        });
        break;
      case 'hideSignals':
        this.signals = [];
        break;
      case 'pulse':
        vibrate(this, command.x, command.z, command.pulses, 18, 1, -1);
        break;
      case 'barrier':
        this.cfg.barrier = command.kind;
        for (let n = 0; n < this.pop.count; n++)
          this.pop.homeSide[this.pop.rows[n]] = this.pop.x[this.pop.rows[n]] < 0 ? 0 : 1;
        break;
      case 'disturb':
        if (command.kind === 'tap') {
          for (let n = 0; n < this.pop.count; n++)
            this.pop.startle[this.pop.rows[n]] = this.rng.range(0.3, 1);
        } else {
          this.disturbances = this.disturbances.filter((d) => d.kind !== command.kind);
          this.disturbances.push({
            kind: command.kind,
            until: this.time + this.cfg.dayLength * (command.kind === 'rain' ? 0.35 : 2),
          });
        }
        break;
      case 'set':
        this.cfg[command.key] = command.value;
        break;
      default:
        this.cfg[command.key] = command.value;
    }
    this.emit({ type: 'command', command, signalId });
  }

  // ---------- agents ----------

  /** Fill the controller's input vector from what this agent can sense where it is. */
  private sense(i: number): void {
    const { pop: p, cfg } = this;
    const o = i * NI;
    const g = i * NG;
    const inp = p.input;
    const x = p.x[i];
    const z = p.z[i];
    const c = Math.cos(p.heading[i]);
    const s = Math.sin(p.heading[i]);
    const hunger = Math.max(0, Math.min(1, (0.95 - p.energy[i]) / 0.8));

    this.fields.probe(0, x, z, probe);
    const level = Math.log1p(probe[0] * 4 * p.genes[g + G.odourGain]) * 0.5;
    const appetite = 0.15 + 0.95 * hunger;
    inp[o] = 1;
    inp[o + 1] =
      level > 0.01
        ? Math.max(-1, Math.min(1, ((-s * probe[1] + c * probe[2]) / (probe[0] + 0.05)) * 3)) * appetite
        : 0;
    inp[o + 2] = Math.min(1.5, level) * appetite;
    inp[o + 3] = Math.max(-1, Math.min(1, (level - p.odourPrev[i]) * 12));
    p.odourPrev[i] = level;

    const gx = p.goalX[i] - x;
    const gz = p.goalZ[i] - z;
    const gd = hypot(gx, gz) + 1e-3;
    p.goalU[i] *= gd < 0.8 ? 0.85 : 0.978;
    const u = p.goalU[i];
    inp[o + 4] = (u * (-s * gx + c * gz)) / gd;
    inp[o + 5] = (u * (c * gx + s * gz)) / gd;
    // Straight behind has no side; turn anyway rather than walk away from the goal.
    if (inp[o + 5] < -0.5 * Math.abs(u)) inp[o + 4] = Math.abs(u) * (inp[o + 4] < 0 ? -1 : 1);
    inp[o + 6] = p.fixValue[i];
    inp[o + 7] = p.fixNovelty[i];
    inp[o + 8] = hunger;
    inp[o + 9] = p.fatigue[i];
    inp[o + 10] = this.light;

    const reach = p.mode[i] === MODE.FLY ? 3 : 1.4;
    const hw = cfg.width / 2;
    const hd = cfg.depth / 2;
    for (let k = 0; k < 2; k++) {
      const a = p.heading[i] + (k ? -0.7 : 0.7);
      const ax = x + Math.cos(a) * reach;
      const az = z + Math.sin(a) * reach;
      let over = Math.max(Math.abs(ax) - hw, Math.abs(az) - hd);
      if (cfg.barrier !== 'none' && ax * x < 0) over = Math.max(over, Math.abs(ax));
      inp[o + 11 + k] = Math.max(0, Math.min(1, (over + 0.2) / reach));
    }
    inp[o + 13] = p.vibLevel[i];
    inp[o + 14] = p.startle[i];
    p.vibLevel[i] *= 0.94;
    p.startle[i] *= 0.9;

    const food = p.mode[i] === MODE.FLY ? -1 : fruitAt(this, x, z);
    p.foodRow[i] = food;
    const t = food >= 0 ? taste(this.fruit[food]) : 0;
    inp[o + 15] = t > 0 ? t * hunger : 0;
    inp[o + 16] = t < 0 ? -t : 0;
    inp[o + 17] = -s * p.neighbourX[i] + c * p.neighbourZ[i];
    inp[o + 18] = Math.min(1, p.neighbours[i] / 6);
    recallPlace(p, i, x, z, c, s, hunger, inp, o + 19);
    inp[o + 21] = 0;
    inp[o + 22] = 0;
    if (cfg.communication) {
      for (let q = 1; q <= 3; q++) {
        this.fields.probe(q, x, z, probe);
        if (probe[0] < 0.02) continue;
        inp[o + 21] += Math.max(-1, Math.min(1, ((-s * probe[1] + c * probe[2]) / (probe[0] + 0.1)) * 2)) / 3;
        inp[o + 22] += Math.min(1, probe[0]) / 3;
      }
    }
    inp[o + 23] = p.mode[i] === MODE.FLY ? 1 : 0;
    p.noise[i] += -0.05 * p.noise[i] + 0.3 * this.rng.sym() * p.genes[g + G.restlessness];
    inp[o + 24] = p.noise[i];
    inp[o + 25] = Math.abs(u) > 0.08 ? Math.exp(-gd / 1.8) * Math.min(1, Math.abs(u) * 2) : 0;
  }

  private look(i: number): void {
    const p = this.pop;
    const x = p.x[i];
    const z = p.z[i];
    const m = this.hash.near(p, x, z, 3, close);
    let nx = 0;
    let nz = 0;
    let n = 0;
    for (let q = 0; q < m; q++) {
      const j = close[q];
      if (j === i) continue;
      const d = hypot(p.x[j] - x, p.z[j] - z) + 0.1;
      nx += (p.x[j] - x) / d;
      nz += (p.z[j] - z) / d;
      n++;
    }
    p.neighbours[i] = n;
    p.neighbourX[i] = n ? nx / n : 0;
    p.neighbourZ[i] = n ? nz / n : 0;
    attend(this, i);
  }

  private learn(i: number, dt: number): void {
    const { pop: p, cfg, time } = this;
    const r = p.reward[i];
    const g = i * NG;
    if (cfg.learning && r !== 0) {
      // Learning is strongest when sugar is first tasted and fades over the meal. Without this, a long meal would
      // drive even barely eligible synapses to full value and everything in the arena would come to predict food.
      if (time - p.lastReward[i] > 5) p.mealClock[i] = 0;
      const onset = Math.exp(-p.mealClock[i] / ADAPTATION);
      p.mealClock[i] += dt;
      p.dopamine[i] = reinforce(p, i, r, p.genes[g + G.learnRate] * onset, cfg.sharedError) * onset;
      reinforceSignals(p, i, r, dt * onset, cfg.socialLearning && cfg.communication);
      if (r > 0) rememberPlace(p, i, r * dt, onset, this.rng);
      if (time - p.lastReward[i] > 20) p.note(i, time, r > 0 ? LOG.MEAL : LOG.BITTER, r);
    } else p.dopamine[i] *= 0.9;
    if (r !== 0) p.lastReward[i] = time;
    p.rewardMean[i] += (r - p.rewardMean[i]) * (dt / 60);
    const o = i * NC * NS;
    if (this.tick % 5 === i % 5) {
      const keep = Math.exp((-5 * dt) / 7);
      for (let k = o; k < o + NC * NS; k++) p.signalTrace[k] *= keep;
      const cues = p.cueTrace.length / p.cap;
      for (let k = i * cues; k < (i + 1) * cues; k++) p.cueTrace[k] *= keep;
      // Without this, only signals that pay would teach anything, and no light could come to mean that none will.
      if (cues && cfg.learning && r === 0) reinforceSignals(p, i, 0, dt * 5, false);
      smellSignals(this, i, dt * 5, probe);
    }
  }

  private act(i: number): void {
    const { pop: p, rng, cfg } = this;
    const { dt } = cfg;
    this.sense(i);
    p.age[i] += dt;
    const asleep = p.mode[i] === MODE.REST && p.startle[i] < 0.2;
    p.saccade[i] -= dt;
    if (p.saccade[i] <= 0) {
      p.saccade[i] = rng.range(0.25, 0.55) * (asleep ? 6 : 1);
      if (!asleep) this.look(i);
    }
    runController(p, i);
    move(this, i, dt);
    this.learn(i, dt);
    p.policyTimer[i] -= dt;
    if (p.policyTimer[i] <= 0) {
      p.policyTimer[i] = rng.range(0.8, 1.2);
      if (!asleep && p.mode[i] !== MODE.FLY) maybeSignal(this, i);
    }
  }

  // ---------- time ----------

  /** Advance one fixed timestep. */
  step(): void {
    const { cfg, pop: p } = this;
    const { dt } = cfg;
    this.tick++;
    this.time = this.tick * dt;
    if (this.tick % 10 === 0) {
      this.disturbances = this.disturbances.filter((d) => d.until > this.time);
      this.updateClimate();
      this.tendFruit(1);
      this.hatch();
    }
    if (this.signals.length) this.signals = this.signals.filter((s) => s.until > this.time);
    this.fields.step(dt, cfg.barrier);
    this.hash.rebuild(p);
    const rows = p.rows.slice(0, p.count);
    for (let n = 0; n < rows.length; n++) {
      const i = rows[n];
      this.act(i);
      if (this.tick % 10 === i % 10) this.live(i);
    }
  }

  /** Light, metabolism and the ground under the fruit are refreshed only now and then, so a save records them. */
  get slow(): Slow {
    return { light: this.light, metabolicRate: this.metabolicRate, footprint: this.footprint };
  }

  /** Rebuild what is derived from saved state. Without `slow` values, those are computed for this moment. */
  resume(slow?: Slow): void {
    this.time = this.tick * this.cfg.dt;
    this.updateClimate();
    this.fruitChanged();
    if (slow) {
      Object.assign(this, slow);
      this.terrain.rebuild(this.footprint);
    }
    this.hash.rebuild(this.pop);
  }

  run(ticks: number): void {
    for (let n = 0; n < ticks; n++) this.step();
  }
}
