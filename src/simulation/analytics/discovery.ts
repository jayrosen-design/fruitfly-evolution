import { MODE } from '../agents/population';
import { signal, type SignalSpec } from '../communication/signals';
import { PRESS } from '../evolution/genome';
import { hypot } from '../hypot';
import { Rng } from '../rng';
import type { SimEvent, World } from '../world';
import { KNOWS, valuesOf } from './knowledge';
import { assess, lifts, shareElsewhere, STATES, type Rosetta } from './rosetta';
import { clusters, type Society } from './society';
import { jsDivergence, mean, SHUFFLES, shuffleTest } from './stats';

export type DiscoveryKind =
  | 'association'
  | 'agent-signal'
  | 'group-movement'
  | 'social-learning'
  | 'tradition'
  | 'divergence'
  | 'reciprocal'
  | 'combination'
  | 'transmission'
  | 'gathering';

export interface Discovery {
  number: number;
  kind: DiscoveryKind;
  title: string;
  time: number;
  generation: number;
  population: number;
  summary: string;
  evidence: [string, string][];
  /** Chance of a result at least this strong if nothing were going on, from the test named in `test`. */
  p: number;
  test: string;
  alternatives: string[];
  /** Research level whose controlled experiment addresses the same question. */
  experiment: string;
}

interface Mark {
  t: number;
  tile: number;
  id: number;
}

export interface DiscoveryData {
  found: Discovery[];
  /** Criteria met once and waiting for a second, later confirmation. */
  pending: Record<string, number>;
  answers: { t: number; tile: number }[];
  presses: Mark[];
  /** Which agent stood on which tile, once a second. */
  stays: Mark[];
  /** State at the last time a barrier was lifted. */
  reunion: { t: number; west: number[]; east: number[]; producers: number[][] } | null;
  barrierSince: number;
}

/** Tests are repeated as data arrive, so the threshold is strict and every finding must hold twice, a day apart or less. */
export const ALPHA = 0.001;
/** The same threshold for tests that use a normal approximation. */
const Z = 3.6;
const RECHECK = 40;
/** Cases that must be expected by chance before a normal approximation is used. */
const MIN_EXPECTED = 5;

/** For each agent with at least `least` marks, the number of its hits for each mark. Every agent counts once. */
function perAgent(marks: Mark[], hits: Mark[], least = 1): number[] {
  const count = (list: Mark[]) => {
    const own = new Map<number, number>();
    list.forEach((q) => own.set(q.id, (own.get(q.id) ?? 0) + 1));
    return own;
  };
  const hit = count(hits);
  return [...count(marks)].filter(([, n]) => n >= least).map(([id, n]) => (hit.get(id) ?? 0) / n);
}
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Looks for events that meet written criteria. Nothing here runs on a timer or feeds back into the simulation. */
export class DiscoveryEngine {
  data: DiscoveryData = {
    found: [],
    pending: {},
    answers: [],
    presses: [],
    stays: [],
    reunion: null,
    barrierSince: -1,
  };
  private readonly rng = new Rng(4242);
  private readonly past = new Map<number, [number, number]>();
  private pastTime = 0;

  constructor(
    readonly w: World,
    readonly rosetta: Rosetta,
    readonly society: Society,
    readonly announce: (d: Discovery) => void,
  ) {}

  onEvent(e: SimEvent): void {
    const { w, data } = this;
    if (e.type === 'press') {
      data.presses.push({ t: w.time, tile: e.tile, id: e.id });
    } else if (e.type === 'command' && e.command.do === 'fruit') {
      const { platform } = w.terrain;
      const last = data.presses[data.presses.length - 1];
      if (last && w.time - last.t < 15 && hypot(e.command.x - platform.x, e.command.z - platform.z) < 6)
        data.answers.push({ t: w.time, tile: last.tile });
    } else if (e.type === 'command' && e.command.do === 'barrier') {
      if (e.command.kind !== 'none') {
        if (data.barrierSince < 0) data.barrierSince = w.time;
      } else if (data.barrierSince >= 0) {
        const { west, east, producers } = this.sides();
        data.reunion = { t: w.time, west, east, producers };
        data.barrierSince = -1;
      }
    }
  }

  private sides() {
    const west = new Array(PRESS).fill(0) as number[];
    const east = new Array(PRESS).fill(0) as number[];
    const producers = Array.from({ length: PRESS }, () => [] as number[]);
    const p = this.w.pop;
    for (let n = 0; n < p.count; n++) {
      const id = p.id[p.rows[n]];
      const r = this.society.repertoires.get(id);
      if (!r) continue;
      r.slice(1).forEach((v, k) => {
        (r[0] ? east : west)[k] += v;
        if (v) producers[k].push(id);
      });
    }
    return { west, east, producers };
  }

  has(kind: DiscoveryKind, title?: string): boolean {
    return this.data.found.some((d) => d.kind === kind && (!title || d.title === title));
  }

  /** Record a finding the second time its criterion holds. */
  private report(d: Omit<Discovery, 'number' | 'time' | 'generation' | 'population'>): void {
    const { w, data } = this;
    if (this.has(d.kind, d.title)) return;
    const key = `${d.kind}/${d.title}`;
    const first = data.pending[key];
    if (first === undefined || w.time - first > w.cfg.dayLength) {
      data.pending[key] = w.time;
      return;
    }
    if (w.time - first < RECHECK) return;
    delete data.pending[key];
    const p = w.pop;
    const found: Discovery = {
      ...d,
      number: data.found.length + 1,
      time: w.time,
      population: p.count,
      generation: Math.round(mean([...p.rows.slice(0, p.count)].map((i) => p.generation[i])) * 10) / 10,
    };
    data.found.push(found);
    this.announce(found);
  }

  step(): void {
    const { w } = this;
    if (w.tick % 80 === 0) this.movement();
    if (w.tick % 10 === 0) this.standing();
    if (w.tick % 200 !== 0 || w.pop.count < 12) return;
    this.associations();
    this.agentSignals();
    this.divergence();
    this.reciprocity();
    this.gathering();
  }

  private standing(): void {
    const { pop: p, terrain, time: t } = this.w;
    const { stays } = this.data;
    for (let n = 0; n < p.count; n++) {
      const i = p.rows[n];
      const tile = p.mode[i] === MODE.FLY ? -1 : terrain.tileAt(p.x[i], p.z[i]);
      if (tile >= 0) stays.push({ t, tile, id: p.id[i] });
    }
    this.trim();
  }

  /**
   * Forget the oldest marks since the first answer. Those from before it are the baseline and stay. Both lists are cut
   * at the same moment, because presses are divided by time.
   */
  private trim(): void {
    const { data } = this;
    const start = data.answers.length ? data.answers[0].t : 0;
    const recent = data.stays.filter((q) => q.t >= start);
    if (recent.length <= 2500) return;
    const cut = recent[500].t;
    const keep = (q: Mark) => q.t < start || q.t >= cut;
    data.presses = data.presses.filter(keep);
    data.stays = data.stays.filter(keep);
  }

  private associations(): void {
    const { w, rosetta } = this;
    const p = w.pop;
    const { human } = rosetta.data;
    const taught = new Set(rosetta.data.fedInLight);
    const controlSpec: SignalSpec = signal('cross', 140);
    human.forEach((h) => {
      const a = assess(h, human);
      if (a.status === 'Supported association' || a.status === 'Generalised association') {
        this.report({
          kind: 'association',
          title: `Learned association with ${h.name.toLowerCase()}`,
          summary: `Agents approach this signal without food present, more often than an identical world without the signal.`,
          evidence: [
            ['Approach without food', pct(a.response)],
            ['Same moments without the signal', pct(a.baseline)],
            ['Showings without food', String(a.probes)],
            ['Different agents', String(h.agents.length)],
          ],
          p: a.p,
          test: 'Sign-flip test over showings',
          alternatives: a.alternatives,
          experiment: 'association',
        });
      }

      if (h.lastPaired < 0) {
        const parts = human.filter(
          (o) =>
            o !== h &&
            o.lastPaired >= 0 &&
            (o.spec.shape === h.spec.shape ||
              Math.abs(o.spec.hue - h.spec.hue) < 25 ||
              (o.spec.flashes && o.spec.flashes === h.spec.flashes)),
        );
        const best = Math.max(0, ...parts.map((o) => assess(o, human)).map((q) => q.response - q.baseline));
        const never = human
          .filter((o) => o !== h && o.lastPaired < 0 && !parts.includes(o))
          .map((o) => assess(o, human))
          .filter((q) => q.probes >= 5);
        if (
          parts.length >= 2 &&
          a.probes >= 5 &&
          a.p < 0.05 &&
          never.length &&
          a.response - a.baseline > Math.max(best, ...never.map((q) => q.response - q.baseline)) + 0.05
        ) {
          this.report({
            kind: 'combination',
            title: `Response to an unfamiliar combination: ${h.name.toLowerCase()}`,
            summary:
              'A signal never paired with food draws more approach than either of the trained signals it combines.',
            evidence: [
              ['Approach above sham', pct(a.response - a.baseline)],
              ['Best trained part', pct(best)],
              ['Showings', String(a.probes)],
            ],
            p: a.p,
            test: 'Sign-flip test over showings',
            alternatives: ['Learned values may simply add. That is not grammar.'],
            experiment: 'composition',
          });
        }
        return;
      }

      const values = valuesOf(w, h.spec);
      const control = valuesOf(w, controlSpec);
      const fed = new Set(h.fedBeside);
      const watched: number[] = [];
      const unexposed: number[] = [];
      const later: number[] = [];
      const laterControl: number[] = [];
      for (let n = 0; n < p.count; n++) {
        const i = p.rows[n];
        const v = values[n] - control[n];
        if (!fed.has(p.id[i])) (p.observed[i] > 2 ? watched : unexposed).push(v);
        if (w.time - p.age[i] > h.lastPaired + 5 && !taught.has(p.id[i])) {
          later.push(values[n] > KNOWS ? 1 : 0);
          laterControl.push(control[n] > KNOWS ? 1 : 0);
        }
      }
      // A signal that looks like fruit is valued without anyone teaching it, so it can support neither claim below.
      if (h.valuedAtFirst > 0.15) return;
      if (watched.length >= 15 && unexposed.length >= 15) {
        const q = shuffleTest(watched, unexposed, this.rng);
        if (q < ALPHA) {
          this.report({
            kind: 'social-learning',
            title: `Possible social learning of ${h.name.toLowerCase()}`,
            summary:
              'Agents that never ate beside this signal, but have seen others eat, value it more than agents that have done neither.',
            evidence: [
              ['Extra value, observers', mean(watched).toFixed(3)],
              ['Extra value, non-observers', mean(unexposed).toFixed(3)],
              ['Observers', String(watched.length)],
              ['Non-observers', String(unexposed.length)],
            ],
            p: q,
            test: 'Permutation test over agents',
            alternatives: [
              'Agents that saw others eat may also have been nearer the signal, or be older.',
              'Agents were not assigned to groups at random. The level 7 experiment does that.',
            ],
            experiment: 'social',
          });
        }
      }
      if (later.length >= 20) {
        const q = shuffleTest(later, laterControl, this.rng);
        if (q < ALPHA && mean(later) > h.valuedAtFirst + 0.15) {
          this.report({
            kind: 'tradition',
            title: `Possible tradition: ${h.name.toLowerCase()}`,
            summary:
              'Agents born after the last time this signal was paired with food, and never fed while any light was on, value it. They do not value a signal that has never been shown.',
            evidence: [
              ['Born later and value it', pct(mean(later))],
              ['Same agents, unshown signal', pct(mean(laterControl))],
              ['Population before it was first shown', pct(h.valuedAtFirst)],
              ['Agents counted', String(later.length)],
              ['Days since last pairing', ((w.time - h.lastPaired) / w.cfg.dayLength).toFixed(1)],
            ],
            p: q,
            test: 'Permutation test over agents',
            alternatives: [
              'The signal may resemble something edible that these agents did experience, such as fruit of a similar colour.',
              'Learned preferences are not inherited in this model, but attraction to one hue can be learned from fruit.',
            ],
            experiment: 'culture',
          });
        }
      }
    });
  }

  private agentSignals(): void {
    const { rosetta } = this;
    const { agent } = rosetta.data;
    agent.forEach((a) => {
      if (a.count < 80 || a.agents.length < 12) return;
      // The approximation below needs enough expected cases. Three uses where a third of one is expected prove nothing.
      const signallers = Math.min(a.count, a.agents.length);
      const l = lifts(a, agent).map((v, s) =>
        signallers * shareElsewhere(a, agent, s) < MIN_EXPECTED ? 0 : v,
      );
      const k = l.indexOf(Math.max(...l));
      const base = shareElsewhere(a, agent, k);
      const expected = a.count * base;
      const z = (a.states[k] - expected) / Math.sqrt(expected * (1 - base) + 1e-9);
      // One prolific agent must not carry the result: count at most as many observations as there are signallers.
      const deflated = z * Math.sqrt(Math.min(1, a.agents.length / a.count));
      if (l[k] < 1.5 || deflated < Z) return;
      this.report({
        kind: 'agent-signal',
        title: `Repeated use of ${a.name} while ${STATES[k]}`,
        summary: `${a.agents.length} agents use this signal in this state ${l[k].toFixed(1)} times as often as they use their other signals in it.`,
        evidence: [
          ['Times observed', String(a.count)],
          ['Agents', String(a.agents.length)],
          ['Share produced in this state', pct(a.states[k] / a.count)],
          ['Same share for other signals', pct(base)],
          ['Listeners that came', a.heard ? pct(a.came / a.heard) : 'none in range'],
          ['Same, beside a silent agent', a.shamHeard ? pct(a.shamCame / a.shamHeard) : 'none in range'],
        ],
        p: Math.exp(-0.5 * deflated * deflated) / 2,
        test: 'Normal approximation, one observation per agent',
        alternatives: [
          'Signals are copied and reinforced during meals by design, so use while feeding is the easiest pattern to reach.',
          'Regular use in one state is a cue. It does not show an intention to inform.',
        ],
        experiment: 'reciprocal',
      });
    });
  }

  private divergence(): void {
    const { w, data, society } = this;
    const { west, east } = this.sides();
    const p = w.pop;
    if (data.barrierSince >= 0 && w.time - data.barrierSince > w.cfg.dayLength) {
      const reps: [number, number[]][] = [];
      for (let n = 0; n < p.count; n++) {
        const r = society.repertoires.get(p.id[p.rows[n]]);
        if (r && r.slice(1).some((v) => v)) reps.push([r[0], r.slice(1)]);
      }
      const side = reps.map(([s]) => s);
      const nEast = side.filter((s) => s).length;
      if (nEast >= 12 && reps.length - nEast >= 12) {
        // Agents, not signals, are shuffled between sides, and each agent counts once.
        const unit = reps.map(([, r]) => {
          const t = r.reduce((s, v) => s + v, 0);
          return r.map((v) => v / t);
        });
        const score = (s: number[]) => {
          const a = new Array(PRESS).fill(0) as number[];
          const b = new Array(PRESS).fill(0) as number[];
          unit.forEach((r, n) => r.forEach((v, k) => ((s[n] ? a : b)[k] += v)));
          return jsDivergence(a, b);
        };
        const observed = score(side);
        let hits = 0;
        for (let k = 0; k < 1500; k++) if (score(this.rng.shuffle([...side])) >= observed) hits++;
        const q = (hits + 1) / 1501;
        if (q < ALPHA) {
          this.report({
            kind: 'divergence',
            title: 'Signalling differs between the separated populations',
            summary: 'Agents on the two sides of the barrier use their signals in different proportions.',
            evidence: [
              ['Divergence (0 to 1)', observed.toFixed(3)],
              ['West, agents', String(reps.length - nEast)],
              ['East, agents', String(nEast)],
              ['Days apart', ((w.time - data.barrierSince) / w.cfg.dayLength).toFixed(1)],
            ],
            p: q,
            test: 'Permutation of agents between sides',
            alternatives: [
              'Inherited signalling biases drift too. Repeat with social learning off to separate culture from ancestry.',
            ],
            experiment: 'culture',
          });
        }
      }
    }
    if (data.reunion && w.time - data.reunion.t > w.cfg.dayLength) {
      const share = (v: number[], k: number) =>
        v[k] /
        Math.max(
          1,
          v.reduce((s, q) => s + q, 0),
        );
      const { reunion } = data;
      (
        [
          [reunion.east, reunion.west, west, 'eastern', 'western'],
          [reunion.west, reunion.east, east, 'western', 'eastern'],
        ] as const
      ).forEach(([from, to, now, a, b]) => {
        for (let k = 0; k < PRESS; k++) {
          const n = now.reduce((s, q) => s + q, 0);
          if (n < 100 || share(from, k) < 0.2 || share(to, k) > 0.08 || share(now, k) < 0.2) continue;
          const alive = reunion.producers[k].filter((id) => p.rowOf(id) >= 0).length;
          const base = Math.max(0.01, share(to, k));
          const z = (share(now, k) - base) / Math.sqrt((base * (1 - base)) / Math.min(n, 60));
          if (z < Z) continue;
          this.report({
            kind: 'transmission',
            title: `Possible cultural transmission of ${this.rosetta.data.agent[k].name}`,
            summary: `A signal common in the ${a} population before the barrier was lifted is now common among agents of ${b} origin.`,
            evidence: [
              [`Share in the ${b} population before`, pct(share(to, k))],
              ['Share now', pct(share(now, k))],
              ['Original producers alive', String(alive)],
              ['Days since the barrier was lifted', ((w.time - reunion.t) / w.cfg.dayLength).toFixed(1)],
            ],
            p: Math.exp(-0.5 * z * z) / 2,
            test: 'Normal approximation, at most 60 effective observations',
            alternatives: [
              'Interbreeding can carry an inherited bias across. Compare a branch with social learning off.',
              'The two populations may have changed in the same direction by chance.',
            ],
            experiment: 'culture',
          });
        }
      });
    }
  }

  private reciprocity(): void {
    const { w, data } = this;
    if (data.answers.length < 8) return;
    const counts = new Array(9).fill(0) as number[];
    data.answers.forEach((a) => counts[a.tile]++);
    const tile = counts.indexOf(Math.max(...counts));
    const start = data.answers[0].t;
    const old = (q: Mark) => q.t < start;
    const since = (q: Mark) => q.t >= start;
    const here = (q: Mark) => q.t >= start && q.tile === tile;
    const { presses, stays } = data;
    const before = perAgent(
      presses.filter(old),
      presses.filter((q) => old(q) && q.tile === tile),
    );
    const after = perAgent(presses.filter(since), presses.filter(here));
    if (counts[tile] < 8 || before.length < 12 || after.length < 12 || w.time - start < 120) return;
    const [x, y] = [mean(before), mean(after)];
    if (y < x * 1.4) return;
    const q = shuffleTest(after, before, this.rng);
    if (q >= ALPHA) return;
    // Food near the tile brings agents there, and agents on a tile press it. That raises the share above but not how
    // often they press for the time they stand there. The baseline is any tile, or few agents would have one.
    const slow = perAgent(stays.filter(old), presses.filter(old), 3);
    const fast = perAgent(stays.filter(here), presses.filter(here), 3);
    if (slow.length < 12 || fast.length < 12 || shuffleTest(fast, slow, this.rng) >= 0.05) return;
    this.report({
      kind: 'reciprocal',
      title: `Potential reciprocal exchange at tile ${tile + 1}`,
      summary:
        'More of the presses of each agent go to the tile you answer than before you began, and agents that stand there press more often.',
      evidence: [
        ['Share of presses on this tile before, per agent', pct(x)],
        ['Share since, per agent', pct(y)],
        ['Presses for each minute on a tile before', (60 * mean(slow)).toFixed(1)],
        ['For each minute on this tile since', (60 * mean(fast)).toFixed(1)],
        ['Your answers', String(counts[tile])],
        ['Agents pressing before', String(before.length)],
        ['Agents pressing since', String(after.length)],
      ],
      p: q,
      test: 'Permutation tests over agents, the second at 0.05',
      alternatives: [
        'Agents may press more because they feed nearby, whatever led to the food. The level 9 experiment uses a yoked control for this.',
        'Repeating what paid is operant learning. It is not evidence of an intention to communicate.',
      ],
      experiment: 'reciprocal',
    });
  }

  private gathering(): void {
    const { w, society } = this;
    const { heat } = society.data;
    const m = mean(heat);
    if (m < 0.5 || w.day < 1) return;
    const k = heat.indexOf(Math.max(...heat));
    const x = (k % society.nx) + 0.5 - w.cfg.width / 2;
    const z = Math.floor(k / society.nx) + 0.5 - w.cfg.depth / 2;
    const foodNear = w.fruit.some((f) => hypot(f.x - x, f.z - z) < f.r + 3) || w.signals.length > 0;
    const { platform } = w.terrain;
    if (foodNear || hypot(x - platform.x, z - platform.z) < 4 || heat[k] < 8 * m) return;
    const here = [...w.pop.rows.slice(0, w.pop.count)].filter(
      (i) => hypot(w.pop.x[i] - x, w.pop.z[i] - z) < 2.5,
    ).length;
    const expected = (w.pop.count * Math.PI * 2.5 ** 2) / (w.cfg.width * w.cfg.depth);
    if (here < 10 || here < 4 * expected) return;
    this.report({
      kind: 'gathering',
      title: `Gathering place near ${x.toFixed(0)}, ${z.toFixed(0)}`,
      summary: 'Agents crowd one spot with no food, light or platform nearby.',
      evidence: [
        ['Agents there now', String(here)],
        ['Expected if spread evenly', expected.toFixed(1)],
        ['Occupancy against the average', `${(heat[k] / m).toFixed(0)}x`],
      ],
      p: Math.exp(-here * Math.log(here / expected) + here - expected),
      test: 'Poisson bound against even spacing',
      alternatives: [
        'Food may have lain here recently, and agents return to remembered feeding places.',
        'The ground may funnel walkers here.',
      ],
      experiment: 'social',
    });
  }

  /** Do neighbouring agents travel together? Compared with the same journeys dealt out to random agents. */
  private movement(): void {
    const { w } = this;
    const p = w.pop;
    const moved = new Map<number, [number, number]>();
    if (w.time - this.pastTime < 9) {
      for (let n = 0; n < p.count; n++) {
        const i = p.rows[n];
        const q = this.past.get(p.id[i]);
        if (q) moved.set(i, [p.x[i] - q[0], p.z[i] - q[1]]);
      }
    }
    this.past.clear();
    this.pastTime = w.time;
    for (let n = 0; n < p.count; n++) this.past.set(p.id[p.rows[n]], [p.x[p.rows[n]], p.z[p.rows[n]]]);
    if (moved.size < 30) return;
    const all = [...moved.values()];
    clusters(w, 2.2, 12).forEach((g) => {
      const v = g.map((i) => moved.get(i)).filter((q): q is [number, number] => !!q);
      if (v.length < 12) return;
      const travel = (s: [number, number][]) => hypot(mean(s.map((q) => q[0])), mean(s.map((q) => q[1])));
      const observed = travel(v);
      if (observed < 5) return;
      let hits = 0;
      for (let k = 0; k < SHUFFLES; k++)
        if (travel(Array.from(v, () => all[this.rng.int(all.length)])) >= observed) hits++;
      const q = (hits + 1) / (SHUFFLES + 1);
      const food = w.fruit.some((f) => g.some((i) => hypot(f.x - p.x[i], f.z - p.z[i]) < f.r + 1));
      if (q >= ALPHA) return;
      this.report({
        kind: 'group-movement',
        title: food ? 'Group movement toward food' : 'Group movement without food',
        summary: `${v.length} neighbouring agents moved ${observed.toFixed(1)} cm in the same direction within eight seconds.`,
        evidence: [
          ['Agents in the group', String(v.length)],
          ['Shared displacement', `${observed.toFixed(1)} cm`],
          ['Flying', pct(g.filter((i) => p.mode[i] === MODE.FLY).length / g.length)],
        ],
        p: q,
        test: 'Journeys dealt at random to group members',
        alternatives: [
          food
            ? 'Each agent may have followed the same smell on its own.'
            : 'Each agent may have responded to the same light, wall or odour on its own.',
          'Travelling to one place produces a group on arrival.',
        ],
        experiment: 'social',
      });
    });
  }
}
