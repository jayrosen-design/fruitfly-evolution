import type { Rng } from '../rng';

/** Inherited scalar parameters: [name, founder mean, minimum, maximum, description]. */
export const GENES = [
  ['learnRate', 0.045, 0, 0.2, 'Synaptic change per reward step'],
  ['traceTau', 7, 1, 40, 'Seconds a seen stimulus stays eligible for learning'],
  ['memoryTau', 420, 30, 4000, 'Decay time of short-term memory (s)'],
  ['consolidation', 0.0018, 0, 0.02, 'Transfer to long-term memory per second'],
  ['curiosity', 0.3, 0, 3, 'Pull toward unfamiliar stimuli'],
  ['caution', 0.25, 0, 1, 'Evidence needed before approaching, and reluctance toward the unfamiliar'],
  ['valueGain', 2, 0, 5, 'How strongly learned value steers'],
  ['socialLearning', 0.8, 0, 1, 'Reinforcement from watching another agent feed'],
  ['imitation', 1.2, 0, 4, 'Copying of signals heard while reinforced'],
  ['operantRate', 0.5, 0, 3, 'Reinforcement of own signals'],
  ['odourGain', 1, 0.1, 3, 'Olfactory sensitivity'],
  ['speed', 1, 0.5, 1.8, 'Locomotor speed, paid for in energy'],
  ['acuity', 1, 0.4, 2, 'Visual acuity'],
  ['restlessness', 1, 0, 3, 'Spontaneous turning'],
  ['tint', 0.5, 0, 1, 'Body tint. Neutral: it affects nothing and drifts, so it marks lineages'],
] as const;
export const NG = GENES.length;
export type GeneName = (typeof GENES)[number][0];
export const G = Object.fromEntries(GENES.map((g, i) => [g[0], i])) as Record<GeneName, number>;

/** Inputs to the motor controller. "Side" inputs are positive when the cause lies toward increasing heading. */
export const INPUTS = [
  'bias',
  'odour side',
  'odour level',
  'odour change',
  'goal side',
  'goal ahead',
  'attended value',
  'attended novelty',
  'hunger',
  'fatigue',
  'light',
  'wall side +',
  'wall side −',
  'vibration',
  'startle',
  'sweet taste',
  'bitter taste',
  'neighbour side',
  'neighbour density',
  'place side',
  'place ahead',
  'signal odour side',
  'signal odour level',
  'airborne',
  'spontaneous drive',
  'goal looming',
] as const;
export const NI = INPUTS.length;
export const OUTPUTS = ['turn', 'walk', 'fly', 'feed', 'rest', 'groom'] as const;
export const NO = OUTPUTS.length;

/** Signals an agent can produce, and the internal context that can drive each one. */
export const EMISSIONS = [
  'chemical A',
  'chemical B',
  'chemical C',
  'one pulse',
  'two pulses',
  'three pulses',
  'four pulses',
  'tile press',
] as const;
export const NS = EMISSIONS.length;
export const PRESS = 7;
export const CONTEXTS = [
  'always',
  'hungry',
  'feeding',
  'attending to value',
  'attending to novelty',
  'in company',
  'just heard a signal',
  'on the platform',
] as const;
export const NC = CONTEXTS.length;

/**
 * Founder reflexes, written by hand as [output, input, weight]. They stand for the innate behaviour of a hatchling:
 * climb a fruit-odour gradient, turn from walls, extend the proboscis to sugar, sleep in the dark when tired.
 * There is no reflex toward any light, shape, colour, pulse count, agent chemical or other agent.
 * From the founders on, these weights mutate and are selected like every other inherited number.
 */
const REFLEXES: [number, number, number][] = [
  [0, 1, 2.4],
  [0, 4, 3.2],
  [0, 11, -2.6],
  [0, 12, 2.6],
  [0, 19, 1],
  [0, 24, 1.1],
  [1, 0, 0.3],
  [1, 8, 0.6],
  [1, 5, 0.5],
  [1, 2, -0.35],
  [1, 9, -0.5],
  [1, 25, -0.8],
  [1, 14, 1.5],
  [2, 0, -1],
  [2, 8, 0.75],
  [2, 2, -1.3],
  [2, 9, -0.6],
  [2, 10, 0.25],
  [2, 14, 3],
  [2, 23, 0.95],
  [2, 24, 0.9],
  [2, 25, -2.6],
  [2, 15, -3],
  [3, 0, -0.35],
  [3, 15, 4],
  [3, 16, -4],
  [3, 14, -2],
  [4, 0, -0.7],
  [4, 9, 2.2],
  [4, 10, -1],
  [4, 8, -0.9],
  [4, 14, -3],
  [4, 13, -0.4],
  [4, 23, -1],
  [5, 0, -1.25],
  [5, 24, -0.9],
  [5, 14, -2],
  [5, 23, -2],
  [5, 8, -0.4],
];

/** Lengths of the inherited arrays, in storage order. */
export function genomeLayout(hidden: number) {
  return [
    ['genes', NG],
    ['wSkip', NI * NO],
    ['wIn', NI * hidden],
    ['wRec', hidden * hidden],
    ['wOut', hidden * NO],
    ['signalInnate', NC * NS],
  ] as const;
}

export function genomeSize(hidden: number): number {
  return genomeLayout(hidden).reduce((s, [, n]) => s + n, 0);
}

const clampGene = (g: number, v: number) => Math.min(GENES[g][3], Math.max(GENES[g][2], v));

export function founderGenome(hidden: number, rng: Rng): Float32Array {
  const out = new Float32Array(genomeSize(hidden));
  let o = 0;
  for (let g = 0; g < NG; g++)
    out[o++] = clampGene(g, g === G.tint ? rng.next() : GENES[g][1] * Math.exp(rng.normal() * 0.18));
  const skip = o;
  REFLEXES.forEach(([to, from, weight]) => {
    out[skip + to * NI + from] = weight;
  });
  for (let k = 0; k < NI * NO; k++) out[o++] += rng.normal() * 0.06;
  for (let k = 0; k < NI * hidden; k++) out[o++] = rng.normal() * 0.35;
  for (let k = 0; k < hidden * hidden; k++) out[o++] = rng.normal() * 0.3;
  for (let k = 0; k < hidden * NO; k++) out[o++] = rng.normal() * 0.12;
  // Signalling starts as rare, individually biased babbling with no link to any circumstance.
  for (let c = 0; c < NC; c++)
    for (let s = 0; s < NS; s++) out[o++] = c === 0 ? -5 + rng.normal() * 0.5 : rng.normal() * 0.15;
  return out;
}

/** Uniform crossover of two inherited vectors, then mutation. Nothing learned in life is passed on here. */
export function inherit(a: Float32Array, b: Float32Array, mutation: number, rng: Rng): Float32Array {
  const out = new Float32Array(a.length);
  for (let k = 0; k < a.length; k++) {
    let v = rng.next() < 0.5 ? a[k] : b[k];
    if (k < NG) {
      if (k === G.tint) v += rng.normal() * mutation * 0.6;
      else v *= Math.exp(rng.normal() * mutation);
      v = clampGene(k, v);
    } else if (mutation > 0 && rng.next() < 0.08) {
      v += rng.normal() * mutation * 4;
    }
    out[k] = v;
  }
  return out;
}
