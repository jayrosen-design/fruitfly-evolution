import type { Discovery } from '../simulation/analytics/discovery';
import type { RosettaData } from '../simulation/analytics/rosetta';
import type { Ancestor, Edge, Metrics, Role } from '../simulation/analytics/society';
import type { HumanSignal, SignalSpec } from '../simulation/communication/signals';
import type { SimConfig } from '../simulation/config';
import type { Fruit } from '../simulation/environment/fruit';
import type { Command, World } from '../simulation/world';
import type { LessonPlan, LessonState } from '../simulation/experiments/lesson';

/** Floats sent for each agent row, in this order. A row whose id is 0 is empty. */
export const FRAME = {
  id: 0,
  x: 1,
  y: 2,
  z: 3,
  heading: 4,
  mode: 5,
  gait: 6,
  tint: 7,
  energy: 8,
  side: 9,
  /** Signal number plus one while a signal is less than a second old. */
  emission: 10,
  speed: 11,
  /** Learned value of the signal chosen for the knowledge overlay. */
  value: 12,
  generation: 13,
} as const;
export const STRIDE = 14;

export type Speed = 0.1 | 1 | 5 | 10 | 100 | 'max';
export const SPEEDS: Speed[] = [0.1, 1, 5, 10, 100, 'max'];

/** What a section of the interface is looking at. Only that is measured and sent. */
export type Topic = 'society' | 'rosetta' | 'individuals' | 'history';

export interface Lineup {
  id: number;
  age: number;
  generation: number;
  energy: number;
  meals: number;
  signals: number;
  presses: number;
  observed: number;
  travelled: number;
  mode: number;
  side: number;
}

export interface Detail {
  id: number;
  alive: boolean;
  generation: number;
  parents: [number, number];
  children: number[];
  age: number;
  energy: number;
  fatigue: number;
  health: number;
  mode: number;
  meals: number;
  signals: number;
  presses: number;
  observed: number;
  travelled: number;
  genes: Float32Array;
  geneMeans: Float32Array;
  input: Float32Array;
  hidden: Float32Array;
  output: Float32Array;
  features: Float32Array;
  active: Uint8Array;
  short: Float32Array;
  long: Float32Array;
  dopamine: number;
  reward: number;
  value: number;
  novelty: number;
  fixKind: number;
  fixRef: number;
  drive: number;
  signalLearned: Float32Array;
  /** Inherited controller weights: input to output, input to hidden, hidden to output. */
  skip: Float32Array;
  into: Float32Array;
  out: Float32Array;
  /** Own history, oldest first: [time, kind, value]. */
  log: [number, number, number][];
}

export interface Scene {
  cfg: SimConfig;
  landmarks: World['terrain']['landmarks'];
  platform: World['terrain']['platform'];
  base: Float32Array;
  nx: number;
  nz: number;
  /** Kenyon-cell wiring: five feature channels for each cell. */
  wiring: Uint8Array;
}

export interface Status {
  tick: number;
  time: number;
  day: number;
  population: number;
  eggs: number;
  births: number;
  deaths: number;
  maxGeneration: number;
  light: number;
  running: boolean;
  /** Simulated seconds computed per real second, measured. */
  rate: number;
  /** Share of real time the worker spends computing. */
  load: number;
  cfg: Pick<
    SimConfig,
    | 'learning'
    | 'socialLearning'
    | 'communication'
    | 'autoFood'
    | 'reproduction'
    | 'mortality'
    | 'barrier'
    | 'memorySpan'
    | 'foodPerDay'
    | 'mutation'
  >;
  disturbances: World['disturbances'];
  lesson: LessonState | null;
  replay: { until: number } | null;
}

export type ToWorker =
  | { type: 'start'; cfg: SimConfig }
  | {
      type: 'load';
      data: ArrayBuffer;
      catchUp?: number;
      set?: Command[];
      /** End any teaching session in this copy. */
      alone?: boolean;
      replay?: { commands: { tick: number; command: Command }[]; until: number };
    }
  | { type: 'run'; running: boolean; speed: Speed }
  | { type: 'step' }
  | { type: 'command'; command: Command }
  | { type: 'lesson'; plan: LessonPlan | null }
  | { type: 'watch'; ids: number[] }
  | { type: 'topics'; topics: Topic[] }
  | { type: 'overlay'; fields: boolean; value: SignalSpec | null }
  | { type: 'annotate'; key: string; note?: string; meaning?: string }
  | { type: 'save'; ticket: number }
  | { type: 'recycle'; buffer: ArrayBuffer };

export type FromWorker =
  | { type: 'scene'; scene: Scene }
  | {
      type: 'frame';
      agents: Float32Array;
      tick: number;
      time: number;
      light: number;
      tiles: Float32Array;
      signals: HumanSignal[];
      fields?: Float32Array;
      pulses: { x: number; z: number; signal: number }[];
    }
  | { type: 'things'; fruit: Fruit[]; eggs: { x: number; z: number }[] }
  | { type: 'status'; status: Status }
  | { type: 'details'; details: Detail[] }
  | {
      type: 'topic';
      topic: 'society';
      contacts: Edge[];
      messages: Edge[];
      roles: Role[];
      groups: number[][];
      heat: Float32Array;
      heatSize: [number, number];
      repertoires: number[][];
      reunited: boolean;
      separatedFor: number;
    }
  | {
      type: 'topic';
      topic: 'rosetta';
      data: RosettaData;
      knowledge: { key: string; share: number; mean: number }[];
      bits: number;
    }
  | { type: 'topic'; topic: 'individuals'; list: Lineup[]; roles: Role[] }
  | {
      type: 'topic';
      topic: 'history';
      history: Metrics[];
      ancestry: Ancestor[];
      deathAges: number[];
      heat: Float32Array;
      heatSize: [number, number];
    }
  | { type: 'journal'; discoveries: Discovery[] }
  | {
      type: 'discovery';
      discovery: Discovery;
      replay: { data: ArrayBuffer; commands: { tick: number; command: Command }[]; until: number } | null;
    }
  | { type: 'saved'; ticket: number; data: ArrayBuffer; day: number; population: number }
  | { type: 'progress'; done: number; total: number }
  | { type: 'error'; message: string };
