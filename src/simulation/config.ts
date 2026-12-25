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
  memorySpan: 1,
  barrier: 'none',
  landscape: true,
  platform: true,
};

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
