import type { SignalSpec } from '../simulation/communication/signals';
import { hypot } from '../simulation/hypot';
import { Rng } from '../simulation/rng';
import type { Command, World } from '../simulation/world';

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

export interface LessonState {
  name: string;
  phase: 'before' | 'pairing' | 'after';
  done: number;
  total: number;
}

const ON = 25;
const GAP = 12;

/**
 * Issues ordinary logged commands and nothing else. It never reads what the agents do, so it cannot chase a result;
 * the only thing it checks is that a test place has no fruit near it.
 */
export class Lesson {
  private n = 0;
  private next: number;
  private readonly rng: Rng;

  constructor(
    readonly plan: LessonPlan,
    readonly name: string,
    w: World,
  ) {
    this.rng = new Rng(w.tick ^ 0x1e55);
    this.next = w.time;
  }

  get state(): LessonState {
    const { before, pairings, after } = this.plan;
    return {
      name: this.name,
      phase: this.n <= before ? 'before' : this.n <= before + pairings ? 'pairing' : 'after',
      done: this.n,
      total: before + pairings + after,
    };
  }

  private spot(w: World): [number, number] {
    const { width, depth } = w.cfg;
    const { platform } = w.terrain;
    let best: [number, number] = [0, 0];
    let clearance = -1;
    for (let t = 0; t < 40; t++) {
      const x = this.rng.range(-width / 2 + 3, width / 2 - 3);
      const z = this.rng.range(-depth / 2 + 3, depth / 2 - 3);
      if (hypot(x - platform.x, z - platform.z) < 5) continue;
      const c = Math.min(7, ...w.fruit.map((f) => hypot(f.x - x, f.z - z)));
      if (c > clearance) [best, clearance] = [[x, z], c];
      if (c >= 7) break;
    }
    return best;
  }

  /** Commands due now, or null when the session is over. */
  step(w: World): Command[] | null {
    if (w.time < this.next) return [];
    const { before, pairings, after, spec } = this.plan;
    if (this.n >= before + pairings + after) return null;
    const paired = this.n >= before && this.n < before + pairings;
    const [x, z] = this.spot(w);
    this.n++;
    this.next = w.time + ON + GAP;
    const show: Command = { do: 'signal', spec, x, z, seconds: ON };
    return paired ? [show, { do: 'fruit', kind: 'drop', x: x + 0.7, z, mass: 5 }] : [show];
  }
}
