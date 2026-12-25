/** `drop` is a sucrose droplet: food with no odour, used so that a signal is not confounded with a smell. */
export const FRUIT_KINDS = ['banana', 'strawberry', 'orange', 'apple', 'grape', 'drop'] as const;
export type FruitKind = (typeof FRUIT_KINDS)[number];

export interface Fruit {
  id: number;
  kind: FruitKind;
  x: number;
  z: number;
  mass: number;
  mass0: number;
  r: number;
  age: number;
  /** Seconds from fresh to fully decomposed. */
  span: number;
  turn: number;
  fromHuman: boolean;
}

/** Hue (degrees), saturation and lightness of the skin, as an eye would see it. */
export const FRUIT_LOOK: Record<FruitKind, [number, number, number]> = {
  banana: [50, 0.85, 0.75],
  strawberry: [356, 0.85, 0.5],
  orange: [28, 0.9, 0.65],
  apple: [95, 0.6, 0.55],
  grape: [285, 0.5, 0.35],
  drop: [200, 0.05, 0.85],
};

const RADIUS: Record<FruitKind, number> = {
  banana: 1.9,
  strawberry: 1.35,
  orange: 2.1,
  apple: 2.0,
  grape: 0.95,
  drop: 0.55,
};

const curve = (t: number, points: [number, number][]) => {
  for (let i = 1; i < points.length; i++) {
    if (t <= points[i][0]) {
      const [a, b] = [points[i - 1], points[i]];
      return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]);
    }
  }
  return points[points.length - 1][1];
};

export const ripeness = (f: Fruit) => Math.min(1, f.age / f.span);

/** Taste, -1 bitter to 1 sweet. Fruit is best while it ferments and bitter once it moulds. */
export const taste = (f: Fruit) =>
  f.kind === 'drop'
    ? 1
    : curve(ripeness(f), [
        [0, 0.55],
        [0.3, 0.95],
        [0.7, 1],
        [0.88, 0.4],
        [1, -0.7],
      ]);

/** Odour released each second. */
export const odour = (f: Fruit) =>
  f.kind === 'drop'
    ? 0
    : curve(ripeness(f), [
        [0, 0.25],
        [0.3, 0.8],
        [0.65, 1],
        [0.9, 0.55],
        [1, 0.25],
      ]) *
      (0.35 + 0.65 * (f.mass / f.mass0)) *
      f.r;

export function fruitRadius(kind: FruitKind, mass: number, mass0: number): number {
  return RADIUS[kind] * (0.55 + 0.45 * Math.cbrt(Math.max(0, mass / mass0)));
}
