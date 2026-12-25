import { MODE } from '../agents/population';
import {
  signalKey,
  signalName,
  signalPosition,
  type HumanSignal,
  type SignalSpec,
} from '../communication/signals';
import { EMISSIONS, PRESS } from '../evolution/genome';
import { hypot } from '../hypot';
import { cloneWorld } from '../persistence/serialize';
import { Rng } from '../rng';
import type { SimEvent, World } from '../world';
import { shareKnowing, valuesOf } from './knowledge';
import { mean, mutualInformation, shuffleTest, signFlipTest, wilson } from './stats';

const REACH = 2.4;
const START = 4.5;
export const STATES = ['feeding', 'just fed', 'hungry', 'other', 'on the platform'] as const;

/** One showing of a human signal, compared with the same seconds in a copy of the world without it. */
export interface Presentation {
  t: number;
  x: number;
  z: number;
  seconds: number;
  /** Food lay within 5 cm at some point, so approach may be to the food. */
  food: boolean;
  /** Fruit odour at the spot when the signal appeared. */
  odour: boolean;
  light: number;
  watched: number;
  reached: number;
  sham: number;
}

export interface HumanEntry {
  key: string;
  name: string;
  spec: SignalSpec;
  first: number;
  /** Share of agents that already valued it just before it was first shown, for example because fruit has its colour. */
  valuedAtFirst: number;
  presentations: Presentation[];
  /** Agents that have approached it, and the generations they came from. */
  agents: number[];
  generations: number[];
  /** Agents that ate beside it. */
  fedBeside: number[];
  lastPaired: number;
  note: string;
  meaning: string;
}

/** Tallies for one signal the agents can produce. */
export interface AgentEntry {
  signal: number;
  name: string;
  first: number;
  count: number;
  states: number[];
  agents: number[];
  generations: number[];
  /** Listeners that came to the source within ten seconds, and the same for a silent agent chosen at the same moment. */
  heard: number;
  came: number;
  shamHeard: number;
  shamCame: number;
  note: string;
}

export interface TileEntry {
  tile: number;
  presses: number;
  answered: number;
  agents: number[];
}

export type Status =
  | 'Collecting'
  | 'Correlation only'
  | 'Attraction, cause unknown'
  | 'Supported association'
  | 'Generalised association'
  | 'Not supported';

export interface Assessment {
  status: Status;
  probes: number;
  paired: number;
  response: number;
  responseCI: [number, number];
  baseline: number;
  p: number;
  /** Response to this signal before it was ever paired with food, if that was tested. */
  before: number | null;
  /** Chance that this much more approach than to unlearned showings arose from chance, or null when there are too few to compare. */
  learnedP: number | null;
  /** Response at places at least 6 cm from every paired showing. */
  elsewhere: number | null;
  places: number;
  alternatives: string[];
}

/** Seconds for which a light that has gone out can still be credited with a meal. */
const IN_MIND = 10;
export const MIN_PROBES = 5;
/** Showings before teaching, or of signals never taught, needed for a comparison. */
export const MIN_REFERENCE = 3;

/** What the data support for a human signal. Every rule is stated so that it can be argued with. */
export function assess(e: HumanEntry, others: HumanEntry[]): Assessment {
  const rate = (s: Presentation[], k: 'reached' | 'sham') => {
    const n = s.reduce((t, q) => t + q.watched, 0);
    return n ? s.reduce((t, q) => t + q[k], 0) / n : 0;
  };
  const paired = e.presentations.filter((q) => q.food);
  const firstPaired = paired[0]?.t ?? Infinity;
  const free = e.presentations.filter((q) => !q.food);
  const probes = free.filter((q) => paired.length === 0 || q.t > firstPaired);
  const earlier = paired.length ? free.filter((q) => q.t < firstPaired) : [];
  const response = rate(probes, 'reached');
  const baseline = rate(probes, 'sham');
  const gains = (s: Presentation[]) => s.map((q) => (q.watched ? (q.reached - q.sham) / q.watched : 0));
  const diffs = gains(probes);
  const p = signFlipTest(diffs);
  const far = probes.filter((q) => paired.every((r) => hypot(r.x - q.x, r.z - q.z) > 6));
  const places: Presentation[] = [];
  far.forEach((q) => places.every((r) => hypot(r.x - q.x, r.z - q.z) > 5) && places.push(q));
  const never = others
    .filter((o) => o.key !== e.key && !o.presentations.some((q) => q.food))
    .flatMap((o) => o.presentations);
  const before = earlier.length ? rate(earlier, 'reached') - rate(earlier, 'sham') : null;
  // Showings that could not have been learned about: this signal before teaching, and signals never taught.
  const references = [earlier, never].filter((r) => r.length >= MIN_REFERENCE);
  const learnedP = references.length
    ? Math.max(...references.map((r) => shuffleTest(diffs, gains(r), new Rng(13))))
    : null;
  const effect = response - baseline;

  let status: Status;
  if (probes.length < MIN_PROBES)
    status = paired.length >= 3 && probes.length === 0 ? 'Correlation only' : 'Collecting';
  else if (p >= 0.05 || effect < 0.05) status = 'Not supported';
  else if (paired.length < 3 || learnedP === null || learnedP >= 0.05) status = 'Attraction, cause unknown';
  else {
    const f = far.length >= 3 ? rate(far, 'reached') - rate(far, 'sham') : 0;
    status = places.length >= 3 && f >= 0.05 ? 'Generalised association' : 'Supported association';
  }

  const alternatives: string[] = [];
  if (e.valuedAtFirst > 0.15) {
    alternatives.push(
      `${Math.round(e.valuedAtFirst * 100)}% of agents already valued this appearance before it was first shown, probably because some fruit looks similar.`,
    );
  }
  if (probes.length < MIN_PROBES)
    alternatives.push(
      `Only ${probes.length} showings without food so far; at least ${MIN_PROBES} are needed.`,
    );
  const smelly = probes.filter((q) => q.odour).length;
  if (smelly)
    alternatives.push(
      `Fruit odour was present at ${smelly} of ${probes.length} test places, so agents may have followed a smell.`,
    );
  if (learnedP === null)
    alternatives.push(
      `Curiosity or innate preference is not excluded: this signal was not tested ${MIN_REFERENCE} times before pairing, and no never-paired signal has been shown ${MIN_REFERENCE} times.`,
    );
  else if (learnedP >= 0.05 && paired.length)
    alternatives.push(
      'Agents may approach this signal no more than they did before it was paired, or no more than signals that were never paired.',
    );
  if (paired.length && e.presentations.length < 10)
    alternatives.push('Nearby agents may be drawn by each other and not by the signal.');
  if (places.length < 3)
    alternatives.push(
      'Agents may have learned the place and not the signal: test at three or more new places.',
    );
  if (paired.length >= 3)
    alternatives.push('Repeated reward raises general activity. The level 2 experiment controls for this.');
  return {
    status,
    probes: probes.length,
    paired: paired.length,
    response,
    responseCI: wilson(
      probes.reduce((s, q) => s + q.reached, 0),
      probes.reduce((s, q) => s + q.watched, 0),
    ),
    baseline,
    p,
    before,
    learnedP,
    elsewhere: far.length ? rate(far, 'reached') : null,
    places: places.length,
    alternatives,
  };
}

/**
 * How much more often a signal is used in each state than the agents' other signals are. Comparing with other signals,
 * and not with time spent, cancels anything that makes agents signal more in general.
 */
export function lifts(e: AgentEntry, all: AgentEntry[]): number[] {
  return e.states.map((v, k) => {
    const base = shareElsewhere(e, all, k);
    return base > 0 && e.count ? v / e.count / base : 0;
  });
}

/** Share of all other signals that were produced in state `k`. */
export function shareElsewhere(e: AgentEntry, all: AgentEntry[], k: number): number {
  const others = all.filter((o) => o.signal !== e.signal);
  const n = others.reduce((s, o) => s + o.count, 0);
  return n ? others.reduce((s, o) => s + o.states[k], 0) / n : 0;
}

interface Watch {
  signal: HumanSignal;
  key: string;
  eligible: number[];
  reached: Set<number>;
  shamEligible: number[];
  shamReached: Set<number>;
  food: boolean;
  odour: boolean;
}

interface Trial {
  signal: number;
  due: number;
  x: number;
  z: number;
  listeners: number[];
  sx: number;
  sz: number;
  shamListeners: number[];
}

export interface RosettaData {
  human: HumanEntry[];
  agent: AgentEntry[];
  tiles: TileEntry[];
  /** Share of living agents that value each human signal, sampled as time passes. */
  timeline: { day: number; share: Record<string, number> }[];
  /**
   * Agents that were ever fed while a light of the human's was on, or soon after. They may have learned from it.
   * The dead are removed only while a light is on.
   */
  fedInLight: number[];
}

const addTo = (list: number[], v: number) => {
  if (!list.includes(v) && list.length < 4000) list.push(v);
};

/** Records what happens around signals in both directions. It reads the world and never changes it. */
export class Rosetta {
  data: RosettaData = {
    human: [],
    agent: EMISSIONS.slice(0, PRESS).map((name, signal) => ({
      signal,
      name,
      first: -1,
      count: 0,
      states: STATES.map(() => 0),
      agents: [],
      generations: [],
      heard: 0,
      came: 0,
      shamHeard: 0,
      shamCame: 0,
      note: '',
    })),
    tiles: Array.from({ length: 9 }, (_, tile) => ({ tile, presses: 0, answered: 0, agents: [] })),
    timeline: [],
    fedInLight: [],
  };
  private watches: Watch[] = [];
  /** The same world without the human's lights, stepped alongside while any light is on. */
  private shadow: World | null = null;
  private trials: Trial[] = [];
  private readonly rng = new Rng(977);
  private presses: { t: number; tile: number }[] = [];
  /** Last time any light was on. */
  private lit = -Infinity;
  /** Snapshot taken just before a command that shows a light. */
  private pending: World | null = null;

  constructor(readonly w: World) {}

  /** Call before a signal command is applied, so that the shadow starts from the moment before the light. */
  beforeSignal(): void {
    if (!this.shadow) this.pending = cloneWorld(this.w);
  }

  onEvent(e: SimEvent): void {
    const { w, data } = this;
    if (e.type === 'command') {
      const c = e.command;
      if (c.do === 'signal' && e.signalId !== undefined) this.watch(e.signalId, c.spec);
      else if (this.shadow && c.do !== 'hideSignals' && c.do !== 'signal') this.shadow.apply(c);
      if (c.do === 'fruit') {
        const { platform } = w.terrain;
        if (hypot(c.x - platform.x, c.z - platform.z) < 6) {
          const recent = this.presses.filter((q) => w.time - q.t < 20);
          const last = recent[recent.length - 1];
          if (last) data.tiles[last.tile].answered++;
        }
      }
    } else if (e.type === 'press') {
      const t = data.tiles[e.tile];
      t.presses++;
      addTo(t.agents, e.id);
      this.presses.push({ t: w.time, tile: e.tile });
      if (this.presses.length > 400) this.presses.shift();
    } else if (e.type === 'signal' && e.signal < PRESS) {
      const a = data.agent[e.signal];
      const row = w.pop.rowOf(e.id);
      if (a.first < 0) a.first = w.time;
      a.count++;
      a.states[e.state]++;
      addTo(a.agents, e.id);
      if (row >= 0) addTo(a.generations, w.pop.generation[row]);
      if (this.trials.length < 60 && row >= 0) this.follow(e.signal, row);
    } else if (e.type === 'meal') {
      this.watches.forEach((q) => {
        const [x, z] = signalPosition(q.signal, w.time);
        if (hypot(e.x - x, e.z - z) < 5) addTo(this.entry(q.key)!.fedBeside, e.id);
      });
    }
  }

  private entry(key: string): HumanEntry | undefined {
    return this.data.human.find((h) => h.key === key);
  }

  private listeners(row: number): number[] {
    const p = this.w.pop;
    const out: number[] = [];
    for (let n = 0; n < p.count; n++) {
      const i = p.rows[n];
      const d = hypot(p.x[i] - p.x[row], p.z[i] - p.z[row]);
      if (i !== row && d > 2.5 && d < 7 && p.mode[i] !== MODE.REST) out.push(p.id[i]);
    }
    return out;
  }

  private follow(signal: number, row: number): void {
    const p = this.w.pop;
    // The comparison is an agent doing the same thing at the same moment that did not signal.
    const silent = [...p.rows.slice(0, p.count)].filter(
      (i) => i !== row && p.mode[i] === p.mode[row] && this.w.time - p.lastEmissionTime[i] > 5,
    );
    if (!silent.length) return;
    const other = silent[this.rng.int(silent.length)];
    this.trials.push({
      signal,
      due: this.w.time + 10,
      x: p.x[row],
      z: p.z[row],
      listeners: this.listeners(row),
      sx: p.x[other],
      sz: p.z[other],
      shamListeners: this.listeners(other),
    });
  }

  private watch(id: number, spec: SignalSpec): void {
    const { w } = this;
    const s = w.signals.find((q) => q.id === id)!;
    if (!this.shadow) this.shadow = this.pending ?? cloneWorld(w);
    this.pending = null;
    const key = signalKey(spec);
    if (!this.entry(key)) {
      this.data.human.push({
        key,
        name: signalName(spec),
        spec,
        first: w.time,
        valuedAtFirst: shareKnowing(valuesOf(w, spec)),
        presentations: [],
        agents: [],
        generations: [],
        fedBeside: [],
        lastPaired: -1,
        note: '',
        meaning: '',
      });
    }
    const probe = new Float32Array(3);
    w.fields.probe(0, s.x, s.z, probe);
    const eligible = (v: World) => {
      const p = v.pop;
      return [...p.rows.slice(0, p.count)]
        .filter((i) => hypot(p.x[i] - s.x, p.z[i] - s.z) > START)
        .map((i) => p.id[i]);
    };
    this.watches.push({
      signal: { ...s },
      key,
      eligible: eligible(w),
      reached: new Set(),
      shamEligible: eligible(this.shadow),
      shamReached: new Set(),
      food: false,
      odour: probe[0] > 0.15,
    });
  }

  private static mark(v: World, q: Watch, eligible: number[], reached: Set<number>): void {
    const p = v.pop;
    const [x, z] = signalPosition(q.signal, v.time);
    const ok = new Set(eligible);
    for (let n = 0; n < p.count; n++) {
      const i = p.rows[n];
      if (p.mode[i] !== MODE.FLY && ok.has(p.id[i]) && hypot(p.x[i] - x, p.z[i] - z) < REACH)
        reached.add(p.id[i]);
    }
  }

  /** Once per tick, after the world has stepped. */
  step(): void {
    const { w } = this;
    if (this.shadow) {
      this.shadow.step();
      if (w.tick % 3 === 0) {
        this.watches.forEach((q) => {
          Rosetta.mark(w, q, q.eligible, q.reached);
          Rosetta.mark(this.shadow!, q, q.shamEligible, q.shamReached);
          const [x, z] = signalPosition(q.signal, w.time);
          if (w.fruit.some((f) => hypot(f.x - x, f.z - z) < 5)) q.food = true;
        });
      }
      this.watches = this.watches.filter((q) => {
        if (w.signals.some((s) => s.id === q.signal.id)) return true;
        this.finish(q);
        return false;
      });
      if (!this.watches.length) this.shadow = null;
    }
    this.exposure();
    if (w.tick % 10 === 0) this.second();
    if (w.tick % 150 === 0 && this.data.human.length) this.remember();
  }

  private exposure(): void {
    const { w, data } = this;
    const p = w.pop;
    if (w.signals.length) this.lit = w.time;
    if (w.time - this.lit > IN_MIND) return;
    const before = new Set(data.fedInLight);
    data.fedInLight = [...p.rows.slice(0, p.count)]
      .filter((i) => p.reward[i] > 0 || before.has(p.id[i]))
      .map((i) => p.id[i]);
  }

  private finish(q: Watch): void {
    const e = this.entry(q.key)!;
    const seconds = this.w.time - q.signal.born;
    if (seconds < 8 || !q.eligible.length) return;
    const p = this.w.pop;
    e.presentations.push({
      t: q.signal.born,
      x: q.signal.x,
      z: q.signal.z,
      seconds,
      food: q.food,
      odour: q.odour,
      light: this.w.light,
      watched: q.eligible.length,
      reached: q.reached.size,
      sham: Math.round((q.shamReached.size / Math.max(1, q.shamEligible.length)) * q.eligible.length),
    });
    if (e.presentations.length > 400) e.presentations.shift();
    if (q.food) e.lastPaired = this.w.time;
    q.reached.forEach((id) => {
      addTo(e.agents, id);
      const row = p.rowOf(id);
      if (row >= 0) addTo(e.generations, p.generation[row]);
    });
  }

  private second(): void {
    const { w, data } = this;
    const p = w.pop;
    const due = this.trials.filter((t) => t.due <= w.time);
    if (!due.length) return;
    this.trials = this.trials.filter((t) => t.due > w.time);
    const at = new Map<number, number>();
    for (let n = 0; n < p.count; n++) at.set(p.id[p.rows[n]], p.rows[n]);
    const arrived = (ids: number[], x: number, z: number) =>
      ids.filter((id) => {
        const i = at.get(id);
        return i !== undefined && hypot(p.x[i] - x, p.z[i] - z) < 2;
      }).length;
    due.forEach((t) => {
      const a = data.agent[t.signal];
      a.heard += t.listeners.length;
      a.came += arrived(t.listeners, t.x, t.z);
      a.shamHeard += t.shamListeners.length;
      a.shamCame += arrived(t.shamListeners, t.sx, t.sz);
    });
  }

  private remember(): void {
    const { timeline } = this.data;
    timeline.push({
      day: this.w.day,
      share: Object.fromEntries(this.knowledge().map((k) => [k.key, Math.round(k.share * 1000) / 1000])),
    });
    if (timeline.length > 1200) this.data.timeline = timeline.filter((_, k) => k % 2 === 0);
  }

  /** Share of the living population that values each human signal, beside a stimulus nobody has ever been shown. */
  knowledge(): { key: string; name: string; share: number; mean: number }[] {
    return this.data.human.map((h) => {
      const v = valuesOf(this.w, h.spec);
      return { key: h.key, name: h.name, share: shareKnowing(v), mean: mean([...v]) };
    });
  }

  /** Bits by which an agent's signal reduces uncertainty about its state. */
  informationBits(): number {
    return mutualInformation(this.data.agent.map((a) => a.states));
  }
}
