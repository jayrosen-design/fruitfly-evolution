import type { SimConfig } from '../config';
import { G, NC, NG, NI, NO, NS, genomeLayout, genomeSize, type GeneName } from '../evolution/genome';
import { CROWD } from '../memory/neighbours';

export const MODE = { WALK: 0, FLY: 1, FEED: 2, REST: 3, GROOM: 4 } as const;
export const MODE_NAMES = ['walking', 'flying', 'feeding', 'resting', 'grooming'] as const;
export const LOG_LENGTH = 24;
/** Kinds of entry in an agent's own history. */
export const LOG = { HATCHED: 0, MEAL: 1, BITTER: 2, PRESS: 3, PARENT: 4, LEARNED: 5, OBSERVED: 6 } as const;

export type Column = Float32Array | Uint8Array | Int32Array;

/** Named typed-array columns with one stride each, so saving and freeing rows need no per-field code. */
class ColumnStore {
  readonly cap: number;
  /** Kenyon cells, at most 256 because active cells are stored as bytes. */
  readonly K: number;
  /** Kenyon cells active at once. */
  readonly k: number;
  /** Recurrent units. */
  readonly H: number;
  /** Memory cells that reach the signalling policy and the remembered places. None, unless switched on. */
  protected readonly toSignals: number;
  protected readonly toPlaces: number;
  /** Neighbours kept in mind. None, unless switched on. */
  protected readonly crowd: number;
  readonly columns: Record<string, Column> = {};

  constructor(cfg: SimConfig) {
    this.cap = cfg.maxAgents;
    this.K = cfg.kcCount;
    this.k = Math.max(2, Math.round(cfg.kcCount * cfg.kcActive));
    this.H = cfg.hidden;
    this.toSignals = cfg.attentiveSignals ? this.K : 0;
    this.toPlaces = cfg.placeCues ? this.K : 0;
    this.crowd = cfg.crowd ? CROWD : 0;
  }

  private add<T extends Column>(name: string, column: T): T {
    this.columns[name] = column;
    return column;
  }

  protected f32(name: string, stride = 1): Float32Array {
    return this.add(name, new Float32Array(this.cap * stride));
  }

  protected i32(name: string, stride = 1): Int32Array {
    return this.add(name, new Int32Array(this.cap * stride));
  }

  protected u8(name: string, stride = 1): Uint8Array {
    return this.add(name, new Uint8Array(this.cap * stride));
  }

  protected inherited(name: string): Float32Array {
    return this.f32(name, genomeLayout(this.H).find(([n]) => n === name)![1]);
  }
}

/** Agents as parallel columns. Row `i` keeps its place for life; freed rows are reused. */
export class Population extends ColumnStore {
  /** Rows in use, ascending. */
  readonly rows = new Int32Array(this.cap);
  count = 0;
  nextId = 1;

  readonly alive = this.u8('alive');

  // Body
  readonly x = this.f32('x');
  readonly y = this.f32('y');
  readonly z = this.f32('z');
  readonly heading = this.f32('heading');
  readonly speed = this.f32('speed');
  readonly climb = this.f32('climb');
  readonly altitude = this.f32('altitude');
  readonly gait = this.f32('gait');
  readonly mode = this.u8('mode');
  readonly modeTime = this.f32('modeTime');
  readonly foodRow = this.i32('foodRow');

  // Physiology
  readonly energy = this.f32('energy');
  readonly fatigue = this.f32('fatigue');
  readonly health = this.f32('health');
  readonly age = this.f32('age');
  readonly lastBrood = this.f32('lastBrood');

  // Identity and ancestry
  readonly id = this.i32('id');
  readonly parentA = this.i32('parentA');
  readonly parentB = this.i32('parentB');
  readonly generation = this.i32('generation');
  readonly tag = this.u8('tag');
  readonly homeSide = this.u8('homeSide');

  // Attention and goal
  readonly saccade = this.f32('saccade');
  readonly lastLook = this.f32('lastLook');
  readonly fixKind = this.u8('fixKind');
  readonly fixRef = this.i32('fixRef');
  readonly fixX = this.f32('fixX');
  readonly fixZ = this.f32('fixZ');
  readonly fixValue = this.f32('fixValue');
  readonly fixNovelty = this.f32('fixNovelty');
  readonly goalX = this.f32('goalX');
  readonly goalZ = this.f32('goalZ');
  readonly goalU = this.f32('goalU');
  readonly goalRef = this.i32('goalRef');

  // Transient sensory state
  readonly noise = this.f32('noise');
  readonly odourPrev = this.f32('odourPrev');
  readonly startle = this.f32('startle');
  readonly vibLevel = this.f32('vibLevel');
  readonly vibPulses = this.u8('vibPulses');
  readonly vibX = this.f32('vibX');
  readonly vibZ = this.f32('vibZ');
  readonly vibTime = this.f32('vibTime');
  readonly vibFrom = this.i32('vibFrom');
  readonly neighbours = this.f32('neighbours');
  readonly neighbourX = this.f32('neighbourX');
  readonly neighbourZ = this.f32('neighbourZ');

  // Reinforcement
  readonly reward = this.f32('reward');
  readonly rewardMean = this.f32('rewardMean');
  readonly dopamine = this.f32('dopamine');
  readonly lastReward = this.f32('lastReward');
  /** When this agent last saw another one feed. */
  readonly lastObserved = this.f32('lastObserved');
  /** Seconds of reward so far in the current meal. */
  readonly mealClock = this.f32('mealClock');
  readonly policyTimer = this.f32('policyTimer');
  readonly lastEmission = this.u8('lastEmission');
  readonly lastEmissionTime = this.f32('lastEmissionTime');

  // Lifetime counts
  readonly meals = this.i32('meals');
  readonly eaten = this.f32('eaten');
  readonly signals = this.i32('signals');
  readonly presses = this.i32('presses');
  readonly observed = this.i32('observed');
  readonly travelled = this.f32('travelled');

  // Vectors
  readonly genes = this.inherited('genes');
  readonly wSkip = this.inherited('wSkip');
  readonly wIn = this.inherited('wIn');
  readonly wRec = this.inherited('wRec');
  readonly wOut = this.inherited('wOut');
  readonly signalInnate = this.inherited('signalInnate');
  readonly signalLearned = this.f32('signalLearned', NC * NS);
  readonly signalTrace = this.f32('signalTrace', NC * NS);
  /** The same for each memory cell of what was attended lately. Empty unless `attentiveSignals` is on. */
  readonly cueLearned = this.f32('cueLearned', this.toSignals * NS);
  readonly cueTrace = this.f32('cueTrace', this.toSignals * NS);
  readonly heard = this.f32('heard', NS);
  readonly hidden = this.f32('hidden', this.H);
  readonly input = this.f32('input', NI);
  readonly output = this.f32('output', NO);
  readonly wShort = this.f32('wShort', this.K);
  readonly wLong = this.f32('wLong', this.K);
  readonly familiarity = this.f32('familiarity', this.K);
  readonly trace = this.f32('trace', this.K);
  readonly active = this.u8('active', this.k);
  /** Two remembered feeding places as [x, z, strength]. */
  readonly places = this.f32('places', 6);
  /** How strongly each memory cell stands for each of the two places, and how strongly each is being recalled. */
  readonly placeLink = this.f32('placeLink', this.toPlaces * 2);
  readonly placeCue = this.f32('placeCue', 2);
  /** Neighbours last seen feeding, by identity number, the memory cells of what lay beside each, and the next to replace. */
  readonly crowdId = this.i32('crowdId', this.crowd);
  readonly crowdCells = this.u8('crowdCells', this.crowd * this.k);
  readonly crowdNext = this.u8('crowdNext');
  /** Own history as [time, kind, value]; `logCount` is the number ever written. */
  readonly log = this.f32('log', LOG_LENGTH * 3);
  readonly logCount = this.i32('logCount');

  gene(i: number, name: GeneName): number {
    return this.genes[i * NG + G[name]];
  }

  /** Claim a row, zero every column in it and return it, or -1 when full. */
  claim(): number {
    const i = this.alive.indexOf(0);
    if (i < 0) return -1;
    Object.values(this.columns).forEach((c) => {
      const w = c.length / this.cap;
      c.fill(0, i * w, i * w + w);
    });
    this.alive[i] = 1;
    this.id[i] = this.nextId++;
    this.reindex();
    return i;
  }

  release(i: number): void {
    this.alive[i] = 0;
    this.reindex();
  }

  reindex(): void {
    this.count = 0;
    for (let i = 0; i < this.cap; i++) if (this.alive[i]) this.rows[this.count++] = i;
  }

  rowOf(id: number): number {
    for (let n = 0; n < this.count; n++) if (this.id[this.rows[n]] === id) return this.rows[n];
    return -1;
  }

  readGenome(i: number): Float32Array {
    const out = new Float32Array(genomeSize(this.H));
    let o = 0;
    genomeLayout(this.H).forEach(([name, n]) => {
      out.set(this.columns[name].subarray(i * n, i * n + n) as Float32Array, o);
      o += n;
    });
    return out;
  }

  writeGenome(i: number, genome: Float32Array): void {
    let o = 0;
    genomeLayout(this.H).forEach(([name, n]) => {
      (this.columns[name] as Float32Array).set(genome.subarray(o, o + n), i * n);
      o += n;
    });
  }

  note(i: number, time: number, kind: number, value: number): void {
    const o = (i * LOG_LENGTH + (this.logCount[i] % LOG_LENGTH)) * 3;
    this.log[o] = time;
    this.log[o + 1] = kind;
    this.log[o + 2] = value;
    this.logCount[i]++;
  }
}
