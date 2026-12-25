/**
 * What reaches the memory layer when an agent attends to something. Every channel is a physical property.
 * No channel says what the thing is, who made it or what it is for.
 */
export const FEATURES = [
  'hue 0°',
  'hue 60°',
  'hue 120°',
  'hue 180°',
  'hue 240°',
  'hue 300°',
  'bright',
  'dark',
  'two-fold edge',
  'three-fold edge',
  'four-fold edge',
  'five-fold edge',
  'hollow',
  'round',
  'one flash',
  'two flashes',
  'three flashes',
  'motion',
  'bobbing',
  'one pulse',
  'two pulses',
  'three pulses',
  'four pulses',
  'chemical A',
  'chemical B',
  'chemical C',
  'fruit ester',
  'ambient light',
] as const;
export const NF = FEATURES.length;
export const F = {
  HUE: 0,
  BRIGHT: 6,
  DARK: 7,
  EDGE: 8,
  HOLLOW: 12,
  ROUND: 13,
  FLASH: 14,
  MOTION: 17,
  BOB: 18,
  PULSE: 19,
  CHEM: 23,
  ESTER: 26,
  LIGHT: 27,
} as const;

/** Six hue-tuned units. An abstraction: real flies see ultraviolet, blue and green, and see red poorly. */
export function encodeColour(out: Float32Array, hue: number, sat: number, light: number): void {
  for (let k = 0; k < 6; k++) {
    let d = Math.abs(hue - k * 60);
    if (d > 180) d = 360 - d;
    out[F.HUE + k] = sat * Math.exp(-(d * d) / 1800);
  }
  out[F.BRIGHT] = Math.max(0, light - 0.55) * (1.6 - sat);
  out[F.DARK] = Math.max(0, 0.45 - light) * 1.6;
}

/** Angular blur of one ommatidium, radians. Finer edge detail is lost first as things get smaller. */
export const BLUR = 0.06;

export function encodeEdges(
  out: Float32Array,
  harmonics: readonly number[],
  angularRadius: number,
  acuity: number,
): void {
  const s = BLUR / acuity / Math.max(0.01, angularRadius);
  let sum = 0;
  for (let n = 2; n <= 5; n++) {
    const a = harmonics[n - 2] * Math.exp(-0.5 * (n * s) ** 2);
    out[F.EDGE + n - 2] = a;
    sum += a;
  }
  out[F.HOLLOW] = harmonics[4] * Math.exp(-0.5 * (3 * s) ** 2);
  out[F.ROUND] = Math.max(0, 0.7 - 0.5 * sum);
}
