import type { ShapeName } from '../senses/shapes';

/** A light the human projects. Only its appearance reaches the agents. */
export interface SignalSpec {
  shape: ShapeName;
  /** Degrees, 0 to 360. */
  hue: number;
  sat: number;
  light: number;
  /** Flashes in each cycle; 0 is steady. */
  flashes: 0 | 1 | 2 | 3;
  motion: 'still' | 'orbit';
  size: number;
}

export interface HumanSignal {
  id: number;
  spec: SignalSpec;
  x: number;
  z: number;
  born: number;
  until: number;
}

export const signal = (shape: ShapeName, hue: number, extra: Partial<SignalSpec> = {}): SignalSpec => ({
  shape,
  hue,
  sat: 0.9,
  light: 0.6,
  flashes: 0,
  motion: 'still',
  size: 1.5,
  ...extra,
});

export const BLUE_TRIANGLE = signal('triangle', 230);

const HUE_NAMES: [number, string][] = [
  [20, 'Red'],
  [45, 'Orange'],
  [75, 'Yellow'],
  [160, 'Green'],
  [200, 'Cyan'],
  [260, 'Blue'],
  [300, 'Violet'],
  [340, 'Magenta'],
  [361, 'Red'],
];

export function signalName(s: SignalSpec): string {
  const colour = s.sat < 0.15 ? 'White' : HUE_NAMES.find(([h]) => s.hue < h)![1];
  const flash = s.flashes ? `, ${s.flashes} flash${s.flashes > 1 ? 'es' : ''}` : '';
  return `${colour} ${s.shape}${flash}${s.motion === 'orbit' ? ', moving' : ''}`;
}

/** Two projections with the same key are the same sign, whatever their place or size. */
export const signalKey = (s: SignalSpec) =>
  `${s.shape}/${Math.round(s.hue / 20) % 18}/${s.sat < 0.15 ? 0 : 1}/${s.flashes}/${s.motion}`;

export function signalPosition(s: HumanSignal, time: number): [number, number] {
  if (s.spec.motion === 'still') return [s.x, s.z];
  const a = ((time - s.born) * 2 * Math.PI) / 9;
  return [s.x + 2 * Math.cos(a), s.z + 2 * Math.sin(a)];
}

/** Appearance of the nine platform tiles: hue, shape. Every tile looks different and none means anything. */
export const TILES: SignalSpec[] = (
  [
    ['circle', 0],
    ['triangle', 40],
    ['square', 80],
    ['star', 120],
    ['cross', 160],
    ['bar', 200],
    ['ring', 240],
    ['triangle', 280],
    ['square', 320],
  ] as [ShapeName, number][]
).map(([shape, hue]) => signal(shape, hue, { size: 0.55 }));
