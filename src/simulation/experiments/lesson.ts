import { signalName, type SignalSpec } from '../communication/signals';
import { hypot } from '../hypot';
import { Rng } from '../rng';
import type { Command, World } from '../world';

/** A teaching session: the same showings a patient human could make by hand, spaced and randomised. */
export interface LessonPlan {
  spec: SignalSpec;
  /** Showings before any food, which measure curiosity. */
  before: number;
  /** Showings with a sugar drop beside the signal. */
  pairings: number;
  /** Showings afterwards, without food, at new places. */
  after: number;
}

/** Chosen on development seeds as the shortest session that usually gives a clear answer. */
export const FULL_LESSON = { before: 8, pairings: 18, after: 8 };

/** Everything a session needs to continue after a save. */
export interface LessonSave {
  plan: LessonPlan;
  /** Showings made so far. */
  n: number;
  /** Simulated time of the next showing. */
  next: number;
  /** Whether fruit was falling by itself when the session began. */
  supplied: boolean;
  /** Whether food is being withheld at the moment. */
  fasting: boolean;
  seed: number;
}

export interface LessonState {
  name: string;
  phase: 'before' | 'pairing' | 'after';
  done: number;
  total: number;
}

const ON = 25;
const GAP = 12;
/** Shorter between tests, because agents go without food until the last one. */
const TEST_GAP = 5;
/** Seconds without food before each block of tests, so that agents are hungry when tested. */
const FAST = 25;

/**
 * Issues ordinary logged commands and nothing else. It never reads what the agents do, so it cannot chase a result;
 * the only thing it checks is that a test place has no fruit near it.
 *
 * Food is withheld for both blocks of tests, as in laboratory studies of fly learning, and supplied as usual in between.
 * Tests before and after teaching are therefore made under the same conditions.
 */
export class Lesson {
  private constructor(private readonly at: LessonSave) {}

  static start(plan: LessonPlan, w: World): Lesson {
    return new Lesson({
      plan,
      n: 0,
      next: w.time,
      supplied: w.cfg.autoFood,
      fasting: false,
      seed: w.tick ^ 0x1e55,
    });
  }

  static resume(at: LessonSave): Lesson {
    return new Lesson(at);
  }

  save(): LessonSave {
    return this.at;
  }

  /** Commands that put the food supply back as it was found. */
  restore(): Command[] {
    return this.at.fasting ? [{ do: 'set', key: 'autoFood', value: this.at.supplied }] : [];
  }

  get state(): LessonState {
    const { n, plan } = this.at;
    const { before, pairings, after, spec } = plan;
    return {
      name: signalName(spec),
      phase: n <= before ? 'before' : n <= before + pairings ? 'pairing' : 'after',
      done: n,
      total: before + pairings + after,
    };
  }

  private spot(w: World): [number, number] {
    const { width, depth } = w.cfg;
    const { platform } = w.terrain;
    const rng = new Rng(this.at.seed + this.at.n * 7919);
    let best: [number, number] = [0, 0];
    let clearance = -1;
    for (let t = 0; t < 40; t++) {
      const x = rng.range(-width / 2 + 3, width / 2 - 3);
      const z = rng.range(-depth / 2 + 3, depth / 2 - 3);
      if (hypot(x - platform.x, z - platform.z) < 5) continue;
      const c = Math.min(7, ...w.fruit.map((f) => hypot(f.x - x, f.z - z)));
      if (c > clearance) [best, clearance] = [[x, z], c];
      if (c >= 7) break;
    }
    return best;
  }

  /** Commands due now, or null when the session is over. */
  step(w: World): Command[] | null {
    const { at } = this;
    if (w.time < at.next) return [];
    const { before, pairings, after, spec } = at.plan;
    if (at.n >= before + pairings + after) return null;
    const paired = at.n >= before && at.n < before + pairings;
    if (!paired && !at.fasting) {
      at.fasting = true;
      at.next = w.time + FAST;
      return [{ do: 'set', key: 'autoFood', value: false }, { do: 'removeFruit' }];
    }
    const supply = paired ? this.restore() : [];
    if (paired) at.fasting = false;
    const [x, z] = this.spot(w);
    at.n++;
    at.next = w.time + ON + (paired ? GAP : TEST_GAP);
    const show: Command = { do: 'signal', spec, x, z, seconds: ON };
    return paired ? [...supply, show, { do: 'fruit', kind: 'drop', x: x + 0.7, z, mass: 5 }] : [show];
  }
}
