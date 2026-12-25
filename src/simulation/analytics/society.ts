import { MODE } from '../agents/population';
import { NG, PRESS } from '../evolution/genome';
import type { SimEvent, World } from '../world';
import { entropy, mean, mutualInformation, sd } from './stats';

export interface Metrics {
  day: number;
  population: number;
  generation: number;
  energy: number;
  fruit: number;
  /** Energy eaten per agent per day, and the share of supplied fruit energy that was eaten, since the last sample. */
  intake: number;
  births: number;
  deaths: number;
  starved: number;
  /** Signals per agent per day. */
  signalling: number;
  /** Counts of each kind of signal since the last sample. */
  mix: number[];
  signalEntropy: number;
  signalInformation: number;
  /** Bits over activity modes. */
  behaviouralDiversity: number;
  /** Mean coefficient of variation of the inherited parameters. */
  geneticDiversity: number;
  groups: number;
  grouped: number;
  /** Meals begun within 20 s of answering another agent's signal, as a share of answers. */
  payoff: number;
  learnRate: number;
  curiosity: number;
  socialLearning: number;
  /** Mean number of controller weights above 0.1 in magnitude. */
  complexity: number;
}

export interface Edge {
  a: number;
  b: number;
  w: number;
}

export interface Ancestor {
  id: number;
  a: number;
  b: number;
  generation: number;
  born: number;
  died: number;
}

export interface SocietyData {
  history: Metrics[];
  every: number;
  contacts: Edge[];
  messages: Edge[];
  ancestry: Ancestor[];
  deathAges: number[];
  /** Emission counts by agent: [id, homeSide, ...counts]. */
  repertoires: number[][];
  heat: number[];
}

const HEAT_CELL = 1;
const MAX_HISTORY = 1500;

/** Sub-graph of agents that are near one another. */
export function clusters(w: World, radius = 2.2, minimum = 6): number[][] {
  const p = w.pop;
  const seen = new Uint8Array(p.cap);
  const near = new Int32Array(64);
  const out: number[][] = [];
  for (let n = 0; n < p.count; n++) {
    const start = p.rows[n];
    if (seen[start] || p.mode[start] === MODE.FLY) continue;
    seen[start] = 1;
    const group = [start];
    for (let q = 0; q < group.length; q++) {
      const m = w.hash.near(p, p.x[group[q]], p.z[group[q]], radius, near);
      for (let k = 0; k < m; k++) {
        if (seen[near[k]] || p.mode[near[k]] === MODE.FLY) continue;
        seen[near[k]] = 1;
        group.push(near[k]);
      }
    }
    if (group.length >= minimum) out.push(group);
  }
  return out;
}

const pack = (a: number, b: number) => a * 1048576 + b;

/** Measures the population as a whole: history, contacts, ancestry and who answers whom. */
export class Society {
  data: SocietyData;
  readonly nx: number;
  readonly nz: number;
  private contacts = new Map<number, number>();
  private messages = new Map<number, number>();
  private readonly near = new Int32Array(24);
  private mix = new Array(PRESS).fill(0) as number[];
  private window = { signals: 0, answers: 0, paid: 0, births: 0, deaths: 0, starved: 0, eaten: 0 };
  private answered = new Map<number, number>();
  private rep = new Map<number, number[]>();

  constructor(readonly w: World) {
    this.nx = Math.round(w.cfg.width / HEAT_CELL);
    this.nz = Math.round(w.cfg.depth / HEAT_CELL);
    this.data = {
      history: [],
      every: 10,
      contacts: [],
      messages: [],
      ancestry: [],
      deathAges: [],
      repertoires: [],
      heat: new Array(this.nx * this.nz).fill(0),
    };
    const p = w.pop;
    for (let n = 0; n < p.count; n++)
      this.data.ancestry.push({
        id: p.id[p.rows[n]],
        a: 0,
        b: 0,
        generation: p.generation[p.rows[n]],
        born: w.time,
        died: -1,
      });
  }

  /** Plain data for saving. */
  save(): SocietyData {
    const list = (m: Map<number, number>) =>
      [...m].map(([k, v]) => ({ a: Math.floor(k / 1048576), b: k % 1048576, w: Math.round(v * 100) / 100 }));
    this.data.contacts = list(this.contacts);
    this.data.messages = list(this.messages);
    this.data.repertoires = [...this.rep].map(([id, r]) => [id, ...r]);
    return this.data;
  }

  restore(d: SocietyData): void {
    this.data = d;
    this.contacts = new Map(d.contacts.map((e) => [pack(e.a, e.b), e.w]));
    this.messages = new Map(d.messages.map((e) => [pack(e.a, e.b), e.w]));
    this.rep = new Map(d.repertoires.map(([id, ...r]) => [id, r]));
  }

  /** Emission counts of every agent recorded recently: id to [homeSide, ...counts]. */
  get repertoires(): ReadonlyMap<number, number[]> {
    return this.rep;
  }

  onEvent(e: SimEvent): void {
    const { w, window } = this;
    if (e.type === 'birth') {
      window.births++;
      this.data.ancestry.push({ id: e.id, a: e.a, b: e.b, generation: e.generation, born: w.time, died: -1 });
      if (this.data.ancestry.length > 6000) this.data.ancestry.splice(0, 1000);
    } else if (e.type === 'death') {
      window.deaths++;
      if (e.cause === 'starved') window.starved++;
      this.data.deathAges.push(Math.round((e.age / w.cfg.dayLength) * 100) / 100);
      if (this.data.deathAges.length > 2000) this.data.deathAges.shift();
      const a = this.data.ancestry.findLast((q) => q.id === e.id);
      if (a) a.died = w.time;
    } else if (e.type === 'signal') {
      window.signals++;
      if (e.signal === PRESS) return;
      this.mix[e.signal]++;
      let r = this.rep.get(e.id);
      if (!r) {
        const row = w.pop.rowOf(e.id);
        r = [row >= 0 ? w.pop.homeSide[row] : 0, 0, 0, 0, 0, 0, 0, 0];
        this.rep.set(e.id, r);
        if (this.rep.size > 3000) this.rep.delete(this.rep.keys().next().value!);
      }
      r[e.signal + 1]++;
    } else if (e.type === 'respond') {
      if (!e.source) return;
      window.answers++;
      const k = pack(e.source, e.id);
      this.messages.set(k, (this.messages.get(k) ?? 0) + 1);
      this.answered.set(e.id, w.time);
    } else if (e.type === 'meal') {
      const t = this.answered.get(e.id);
      if (t !== undefined && w.time - t < 20) window.paid++;
      this.answered.delete(e.id);
    }
  }

  step(): void {
    const { w } = this;
    if (w.tick % 10 === 0) this.second();
    if (w.tick % Math.round(this.data.every / w.cfg.dt) === 0) this.sample();
  }

  private second(): void {
    const { w } = this;
    const p = w.pop;
    const { heat } = this.data;
    for (let k = 0; k < heat.length; k++) heat[k] *= 0.997;
    for (let n = 0; n < p.count; n++) {
      const i = p.rows[n];
      if (p.mode[i] === MODE.FLY) continue;
      const c = Math.min(this.nx - 1, Math.max(0, Math.floor((p.x[i] + w.cfg.width / 2) / HEAT_CELL)));
      const r = Math.min(this.nz - 1, Math.max(0, Math.floor((p.z[i] + w.cfg.depth / 2) / HEAT_CELL)));
      heat[r * this.nx + c]++;
      const m = w.hash.near(p, p.x[i], p.z[i], 1.1, this.near);
      for (let q = 0; q < m; q++) {
        const j = this.near[q];
        if (p.id[j] <= p.id[i] || p.mode[j] === MODE.FLY) continue;
        const k = pack(p.id[i], p.id[j]);
        this.contacts.set(k, (this.contacts.get(k) ?? 0) + 1);
      }
    }
    if (w.tick % 600 === 0) {
      [this.contacts, this.messages].forEach((m) => {
        m.forEach((v, k) => {
          if (v * 0.8 < 0.6) m.delete(k);
          else m.set(k, v * 0.8);
        });
      });
    }
  }

  private sample(): void {
    const { w, window: q } = this;
    const p = w.pop;
    const rows = [...p.rows.slice(0, p.count)];
    const n = Math.max(1, rows.length);
    const days = this.data.every / w.cfg.dayLength;
    const modes = [0, 0, 0, 0, 0];
    rows.forEach((i) => modes[p.mode[i]]++);
    const cv = Array.from({ length: NG - 1 }, (_, g) => {
      const v = rows.map((i) => p.genes[i * NG + g]);
      return mean(v) ? sd(v) / mean(v) : 0;
    });
    const totals = new Array(PRESS).fill(0) as number[];
    rows.forEach((i) => this.rep.get(p.id[i])?.forEach((v, k) => k && (totals[k - 1] += v)));
    const groups = clusters(w);
    const weights = p.wIn.length / p.cap;
    let strong = 0;
    rows.slice(0, 40).forEach((i) => {
      for (let k = 0; k < weights; k++) if (Math.abs(p.wIn[i * weights + k]) > 0.1) strong++;
    });
    const gene = (g: 'learnRate' | 'curiosity' | 'socialLearning') => mean(rows.map((i) => p.gene(i, g)));
    const m: Metrics = {
      day: w.day,
      population: p.count,
      generation: mean(rows.map((i) => p.generation[i])),
      energy: mean(rows.map((i) => p.energy[i])),
      fruit: w.fruit.reduce((s, f) => s + f.mass, 0),
      intake: (rows.reduce((s, i) => s + p.eaten[i], 0) - q.eaten) / n / days,
      births: q.births,
      deaths: q.deaths,
      starved: q.starved,
      signalling: q.signals / n / days,
      mix: this.mix,
      signalEntropy: entropy(totals),
      signalInformation: this.information(),
      behaviouralDiversity: entropy(modes),
      geneticDiversity: mean(cv),
      groups: groups.length,
      grouped: groups.reduce((s, g) => s + g.length, 0) / n,
      payoff: q.answers ? q.paid / q.answers : 0,
      learnRate: gene('learnRate'),
      curiosity: gene('curiosity'),
      socialLearning: gene('socialLearning'),
      complexity: strong / Math.max(1, Math.min(40, rows.length)),
    };
    m.intake = Math.max(0, m.intake);
    this.window = {
      signals: 0,
      answers: 0,
      paid: 0,
      births: 0,
      deaths: 0,
      starved: 0,
      eaten: rows.reduce((s, i) => s + p.eaten[i], 0),
    };
    this.mix = new Array(PRESS).fill(0) as number[];
    this.data.history.push(m);
    // Long runs keep the whole history at a coarser step.
    if (this.data.history.length > MAX_HISTORY) {
      this.data.history = this.data.history.filter((_, k) => k % 2 === 0);
      this.data.every *= 2;
    }
  }

  /** Bits that knowing which side an agent lives on gives about the signal it uses. */
  private information(): number {
    const table = [new Array(PRESS).fill(0), new Array(PRESS).fill(0)] as number[][];
    this.rep.forEach(([side, ...r]) => r.forEach((v, k) => (table[side][k] += v)));
    return mutualInformation(table);
  }
}

export interface Role {
  id: number;
  role: string;
  evidence: string;
}

/** Descriptions of agents whose behaviour stands more than two standard deviations out. They control nothing. */
export function describeRoles(w: World, s: Society): Role[] {
  const p = w.pop;
  const rows = [...p.rows.slice(0, p.count)].filter((i) => p.age[i] > w.cfg.dayLength);
  if (rows.length < 12) return [];
  const answers = new Map<number, number>();
  s.save().messages.forEach((e) => answers.set(e.a, (answers.get(e.a) ?? 0) + e.w));
  const contacts = new Map<number, number>();
  s.data.contacts.forEach((e) => [e.a, e.b].forEach((id) => contacts.set(id, (contacts.get(id) ?? 0) + 1)));
  const days = (i: number) => p.age[i] / w.cfg.dayLength;
  const measures: [string, (i: number) => number, (v: number) => string][] = [
    [
      'Potential information broker',
      (i) => answers.get(p.id[i]) ?? 0,
      (v) => `its pulses drew ${v.toFixed(0)} recent approaches`,
    ],
    ['Frequent signaller', (i) => p.signals[i] / days(i), (v) => `${v.toFixed(0)} signals a day`],
    ['Wide traveller', (i) => p.travelled[i] / days(i), (v) => `${v.toFixed(0)} cm a day`],
    ['Well connected', (i) => contacts.get(p.id[i]) ?? 0, (v) => `${v.toFixed(0)} recent close contacts`],
    ['Tile user', (i) => p.presses[i] / days(i), (v) => `${v.toFixed(1)} presses a day`],
  ];
  return measures.flatMap(([role, read, say]) => {
    const v = rows.map(read);
    const m = mean(v);
    const d = sd(v);
    return rows
      .map((i, k) => ({
        id: p.id[i],
        role,
        z: d ? (v[k] - m) / d : 0,
        evidence: `${say(v[k])}; average ${m.toFixed(1)}`,
      }))
      .filter((q) => q.z > 2)
      .sort((x, y) => y.z - x.z)
      .slice(0, 3)
      .map(({ id, evidence }) => ({ id, role, evidence }));
  });
}
