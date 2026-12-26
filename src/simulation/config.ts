/** Lengths are centimetres and times are simulated seconds throughout the engine. */
export type BarrierKind = 'none' | 'opaque' | 'glass';

export interface SimConfig {
  seed: number;
  /** Seed of the shared Kenyon-cell wiring, kept when agents move to another world. Defaults to `seed`. */
  brainSeed?: number;
  width: number;
  depth: number;
  height: number;
  /** Agents present at the start. */
  founders: number;
  /** Array capacity, and the ceiling on births. */
  maxAgents: number;
  /** Fixed timestep. Every neural and physical update uses it, at every playback speed. */
  dt: number;
  /** Kenyon-cell layer size, and the fraction left active by inhibition. */
  kcCount: number;
  kcActive: number;
  /** Recurrent units in the motor controller. */
  hidden: number;
  dayLength: number;
  yearDays: number;
  lifespanDays: number;
  /** Fruit energy entering the terrarium each day. This sets the carrying capacity. */
  foodPerDay: number;
  autoFood: boolean;
  /** Virtual reproduction, and mutation of inherited parameters. */
  reproduction: boolean;
  mortality: boolean;
  metabolism: boolean;
  mutation: number;
  /** Ablation switches used by controls and parallel universes. */
  learning: boolean;
  socialLearning: boolean;
  communication: boolean;
  /** Everything seen before a reward shares one prediction error, so a cue that already predicts it blocks others. */
  sharedError: boolean;
  /** An agent watching another feed credits what lies beside the eater instead of whatever it looked at lately. */
  jointAttention: boolean;
  /** A meal watched where most others in view are feeding counts for more, and one where few are counts against. */
  conformist: boolean;
  /**
   * Which light, or other thing, each of the last dozen neighbours was last seen feeding beside is remembered. A meal
   * watched then counts by the share of them last seen at the same thing, or in full whenever that is most of them, and
   * against it when it is a minority. Credit goes to what lies beside the eater, as with `jointAttention`.
   */
  crowd: false | 'share' | 'majority';
  /** What an agent signals can come to depend on what it attended to lately, and signals that bring nothing count too. */
  attentiveSignals: boolean;
  /** Things attended shortly before a meal become linked to its place, and seeing them again recalls that place. */
  placeCues: boolean;
  /** Multiplier on every memory time constant. */
  memorySpan: number;
  barrier: BarrierKind;
  /** Rocks, mushrooms and ground relief. Laboratory arenas switch these off. */
  landscape: boolean;
  /** The tiled communication platform. */
  platform: boolean;
}

export const DEFAULT_CONFIG: SimConfig = {
  seed: 1,
  width: 40,
  depth: 26,
  height: 20,
  founders: 160,
  maxAgents: 600,
  dt: 0.1,
  kcCount: 128,
  kcActive: 0.06,
  hidden: 12,
  dayLength: 240,
  yearDays: 12,
  lifespanDays: 9,
  foodPerDay: 190,
  autoFood: true,
  reproduction: true,
  mortality: true,
  metabolism: true,
  mutation: 0.05,
  learning: true,
  socialLearning: true,
  communication: true,
  sharedError: false,
  jointAttention: false,
  conformist: false,
  crowd: false,
  attentiveSignals: false,
  placeCues: false,
  memorySpan: 1,
  barrier: 'none',
  landscape: true,
  platform: true,
};

/** Floor and food for a number of founders. Both grow in proportion, so that a larger population is not a denser one. */
export function roomFor(founders: number): Pick<SimConfig, 'width' | 'depth' | 'foodPerDay'> {
  const { width, depth, foodPerDay } = DEFAULT_CONFIG;
  const share = founders / DEFAULT_CONFIG.founders;
  const side = Math.sqrt(Math.max(1, share));
  return {
    // Even numbers, so that a barrier lies on a line of the chemical grid.
    width: 2 * Math.round((width * side) / 2),
    depth: 2 * Math.round((depth * side) / 2),
    foodPerDay: Math.round(share * foodPerDay),
  };
}

/** Laboratory arena: fixed population, no births or deaths, no background fruit, bare floor, and no
 * platform, whose coloured tiles would otherwise be background cues present at every reward. */
export const LAB_CONFIG: SimConfig = {
  ...DEFAULT_CONFIG,
  width: 28,
  depth: 20,
  founders: 48,
  maxAgents: 120,
  autoFood: false,
  reproduction: false,
  mortality: false,
  landscape: false,
  platform: false,
};
