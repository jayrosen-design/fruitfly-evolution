import { hypot } from '../hypot';
import { LOG, MODE, type Population } from '../agents/population';
import { signalPosition, TILES } from '../communication/signals';
import type { SimConfig } from '../config';
import { FRUIT_LOOK } from '../environment/fruit';
import { G, NG, NI } from '../evolution/genome';
import { extinguish, markEligible, reinforce, reinforceCells } from '../learning/plasticity';
import { shareOfCrowd } from '../memory/neighbours';
import { evokePlaces, headForPlace } from '../memory/spatial';
import { readNovelty, readValue } from '../neural/mushroomBody';
import type { World } from '../world';
import { encodeColour, encodeEdges, F, NF } from './features';
import { SHAPE_HARMONICS, SHAPES } from './shapes';

/** Bookkeeping for analysis and for re-finding a target. None of these numbers reaches a controller. */
export const LOOK = {
  NONE: 0,
  SIGNAL: 1,
  TILE: 2,
  FRUIT: 3,
  LANDMARK: 4,
  AGENT: 5,
  VIBRATION: 6,
  CHEMICAL: 7,
} as const;

const MAX = 48;
const kind = new Uint8Array(MAX);
const ref = new Int32Array(MAX);
const px = new Float32Array(MAX);
const pz = new Float32Array(MAX);
const size = new Float32Array(MAX);
const weight = new Float32Array(MAX);
const salience = new Float32Array(MAX);
/** How strongly the stimulus will be credited if a reward follows. Near things count for more than distant ones. */
const credit = new Float32Array(MAX);
const nearby = new Int32Array(12);
const probe = new Float32Array(3);
const features = new Float32Array(NF);
const besideCells = new Uint8Array(256);
/** Half of the visual field: 137 degrees each side, leaving a blind sector behind. */
const FIELD_COS = Math.cos(2.4);
const MIN_ANGLE = 0.035;

const ROUND = SHAPE_HARMONICS[0];
/** A body outline: long, with a front and a back. */
const BODY = [0.7, 0.25, 0, 0, 0];

let n = 0;

function consider(
  w: World,
  i: number,
  k: number,
  r: number,
  x: number,
  z: number,
  radius: number,
  contrast: number,
): void {
  const p = w.pop;
  const dx = x - p.x[i];
  const dz = z - p.z[i];
  const d = hypot(dx, dz) + 0.05;
  const angle = radius / d;
  // Faint things must be larger to be seen at all.
  if (angle * Math.min(1, contrast) < MIN_ANGLE || n >= MAX) return;
  if (dx * Math.cos(p.heading[i]) + dz * Math.sin(p.heading[i]) < FIELD_COS * d) return;
  if (w.cfg.barrier === 'opaque' && x * p.x[i] < 0) return;
  const s = Math.min(1, angle / 0.14) * contrast;
  kind[n] = k;
  ref[n] = r;
  px[n] = x;
  pz[n] = z;
  size[n] = angle;
  salience[n] = s;
  credit[n] = 0.08 + 0.92 * Math.min(1, angle / 0.6) * Math.min(1, contrast);
  // Inhibition of return: the thing just looked at is less likely to be chosen again.
  weight[n] = s * (p.fixKind[i] === k && p.fixRef[i] === r ? 0.45 : 1);
  n++;
}

/** Turn the chosen stimulus into physical feature channels. */
function describe(w: World, i: number, c: number): void {
  const p = w.pop;
  features.fill(0);
  const acuity = p.genes[i * NG + G.acuity];
  const r = ref[c];
  switch (kind[c]) {
    case LOOK.SIGNAL:
    case LOOK.TILE: {
      const s = kind[c] === LOOK.TILE ? TILES[r] : w.signals.find((q) => q.id === r)!.spec;
      encodeColour(features, s.hue, s.sat, s.light);
      encodeEdges(features, SHAPE_HARMONICS[SHAPES.indexOf(s.shape)], size[c], acuity);
      if (s.flashes) features[F.FLASH + s.flashes - 1] = 1;
      if (kind[c] === LOOK.TILE && w.tileLit[r] > w.time) features[F.BRIGHT] += 0.6;
      features[F.MOTION] = s.motion === 'still' ? 0 : 0.8;
      break;
    }
    case LOOK.FRUIT: {
      const f = w.fruit.find((q) => q.id === r)!;
      const [h, s, l] = FRUIT_LOOK[f.kind];
      const rot = Math.min(1, f.age / f.span) ** 2;
      encodeColour(features, h, s * (1 - 0.6 * rot), l * (1 - 0.6 * rot));
      encodeEdges(features, f.kind === 'banana' ? BODY : ROUND, size[c], acuity);
      break;
    }
    case LOOK.LANDMARK: {
      const o = w.terrain.landmarks[r];
      encodeColour(
        features,
        o.kind === 'mushroom' ? 25 : 40,
        o.kind === 'rock' ? 0.05 : 0.3,
        0.35 + 0.2 * o.tint,
      );
      encodeEdges(features, o.kind === 'log' ? BODY : ROUND, size[c], acuity);
      break;
    }
    case LOOK.AGENT:
      encodeColour(features, 30, 0.3, 0.2);
      encodeEdges(features, BODY, size[c], acuity);
      features[F.MOTION] = p.mode[r] <= MODE.FLY ? 0.8 : 0;
      features[F.BOB] = p.mode[r] === MODE.FEED ? 1 : 0;
      break;
    case LOOK.VIBRATION:
      for (let q = 1; q <= 4; q++) features[F.PULSE + q - 1] = Math.exp(-((q - r) ** 2) / 0.35);
      break;
    default:
      features[F.CHEM + r - 1] = 1;
  }
  // Context reaches the same cells weakly, so memories are partly bound to where they were formed.
  features[F.ESTER] = 0.25 * Math.min(1, p.odourPrev[i]);
  features[F.LIGHT] = 0.2 * w.light;
  for (let q = 0; q < NF; q++) if (features[q] > 0.01) features[q] *= 1 + 0.15 * w.rng.sym();
}

/** The most conspicuous thing in view, other than an agent, within reach of a point. */
function beside(x: number, z: number): number {
  let best = -1;
  for (let c = 0; c < n; c++)
    if (
      kind[c] !== LOOK.AGENT &&
      hypot(px[c] - x, pz[c] - z) < 2.4 &&
      (best < 0 || salience[c] > salience[best])
    )
      best = c;
  return best;
}

/** Of the agents seen feeding, how far those at a point outnumber those elsewhere: 1 for all, 0 for half, -1 for none. */
function majority(p: Population, x: number, z: number): number {
  let here = 0;
  let all = 0;
  for (let c = 0; c < n; c++) {
    if (kind[c] !== LOOK.AGENT || p.mode[ref[c]] !== MODE.FEED || p.reward[ref[c]] <= 0) continue;
    all++;
    if (hypot(px[c] - x, pz[c] - z) < 2.4) here++;
  }
  return all ? (2 * here) / all - 1 : 1;
}

/** What the crowd says about the thing in `besideCells`: from 1 when everybody remembered was last seen there to -1. */
function standing(p: Population, i: number, eater: number, rule: SimConfig['crowd']): number {
  const lead = 2 * shareOfCrowd(p, i, eater, besideCells) - 1;
  return rule === 'majority' ? Math.sign(lead) : lead;
}

/**
 * One gaze shift: choose something in view, recognise it, update what is known about it and decide whether it is
 * worth steering toward or away from.
 */
export function attend(w: World, i: number): void {
  const p = w.pop;
  const { cfg, rng, time } = w;
  const g = i * NG;
  const x = p.x[i];
  const z = p.z[i];
  const passive = 0.12 + 0.88 * w.light;
  n = 0;
  w.signals.forEach((s) => {
    const [sx, sz] = signalPosition(s, time);
    consider(
      w,
      i,
      LOOK.SIGNAL,
      s.id,
      sx,
      sz,
      s.spec.size,
      s.spec.flashes || s.spec.motion !== 'still' ? 1.25 : 1,
    );
  });
  for (let t = 0; t < 9 && cfg.platform; t++) {
    const [tx, tz] = w.terrain.tilePosition(t);
    consider(w, i, LOOK.TILE, t, tx, tz, TILES[t].size, w.tileLit[t] > time ? 0.9 : 0.3);
  }
  w.fruit.forEach((f) => consider(w, i, LOOK.FRUIT, f.id, f.x, f.z, f.r, 0.8 * passive));
  w.terrain.landmarks.forEach((o, k) => {
    if (Math.abs(o.x - x) + Math.abs(o.z - z) < 12)
      consider(w, i, LOOK.LANDMARK, k, o.x, o.z, o.r, 0.35 * passive);
  });
  const m = w.hash.near(p, x, z, 5, nearby);
  for (let q = 0; q < m; q++) {
    const r = nearby[q];
    if (r !== i) consider(w, i, LOOK.AGENT, r, p.x[r], p.z[r], 0.24, 0.6 * passive);
  }
  if (time - p.vibTime[i] < 1.5 && p.vibPulses[i] && n < MAX) {
    kind[n] = LOOK.VIBRATION;
    ref[n] = p.vibPulses[i];
    px[n] = p.vibX[i];
    pz[n] = p.vibZ[i];
    salience[n] = 0.8 * Math.min(1, p.vibLevel[i]);
    weight[n] = salience[n];
    credit[n] = salience[n];
    n++;
  }
  if (cfg.communication && n < MAX - 3) {
    for (let c = 1; c <= 3; c++) {
      w.fields.probe(c, x, z, probe);
      if (probe[0] < 0.06) continue;
      const s = hypot(probe[1], probe[2]) + 1e-6;
      kind[n] = LOOK.CHEMICAL;
      ref[n] = c;
      px[n] = x + (3 * probe[1]) / s;
      pz[n] = z + (3 * probe[2]) / s;
      salience[n] = 0.5 * Math.min(1, probe[0]);
      weight[n] = salience[n];
      credit[n] = salience[n];
      n++;
    }
  }
  if (!n) {
    p.fixKind[i] = LOOK.NONE;
    p.fixValue[i] = 0;
    p.fixNovelty[i] = 0;
    return;
  }
  let total = 0;
  for (let c = 0; c < n; c++) total += weight[c];
  let pick = rng.next() * total;
  let c = 0;
  while (c < n - 1 && (pick -= weight[c]) > 0) c++;

  describe(w, i, c);
  const a = i * p.k;
  w.kenyon.encode(features, p.active, a);
  w.watched.get(p.id[i])?.set(features);
  const value = readValue(p, i, p.active, a);
  const novelty = readNovelty(p, i, p.active, a);
  p.fixKind[i] = kind[c];
  p.fixRef[i] = ref[c];
  p.fixX[i] = px[c];
  p.fixZ[i] = pz[c];
  p.fixValue[i] = value;
  p.fixNovelty[i] = novelty;
  const dist = hypot(px[c] - x, pz[c] - z);
  if (cfg.placeCues) evokePlaces(p, i, time - p.lastLook[i]);
  markEligible(p, i, time - p.lastLook[i], credit[c]);
  p.lastLook[i] = time;

  const hunger = p.input[i * NI + 8];
  if (cfg.learning) {
    const rate = p.genes[g + G.learnRate];
    // An expectation is disconfirmed only when neither this agent nor one it can see has just been fed here.
    const quiet = time - Math.max(p.lastReward[i], p.lastObserved[i]);
    if (dist < 4 && quiet > 3 && kind[c] !== LOOK.AGENT) extinguish(p, i, rate * hunger);
    if (
      cfg.socialLearning &&
      kind[c] === LOOK.AGENT &&
      p.mode[ref[c]] === MODE.FEED &&
      p.reward[ref[c]] > 0
    ) {
      const seen = p.genes[g + G.socialLearning] * 0.8 * (cfg.conformist ? majority(p, px[c], pz[c]) : 1);
      // One look stands for the moment watched, so it counts for more than a single reward step.
      if (cfg.jointAttention || cfg.crowd) {
        const b = beside(px[c], pz[c]);
        if (b >= 0) {
          describe(w, i, b);
          w.kenyon.encode(features, besideCells, 0);
          const crowd = cfg.crowd ? standing(p, i, p.id[ref[c]], cfg.crowd) : 1;
          p.dopamine[i] = reinforceCells(
            p,
            i,
            besideCells,
            seen * crowd,
            rate * 8 * credit[b],
            cfg.sharedError,
          );
        }
      } else p.dopamine[i] = reinforce(p, i, seen, rate * 8, cfg.sharedError);
      p.lastObserved[i] = time;
      p.observed[i]++;
      if (p.observed[i] === 1) p.note(i, time, LOG.OBSERVED, p.id[ref[c]]);
    }
  }

  // Caution is the evidence an agent needs: value below half of it does not attract.
  const caution = p.genes[g + G.caution];
  const worth =
    p.genes[g + G.valueGain] *
    (value > 0 ? Math.max(0, value - 0.5 * caution) * (0.15 + 0.95 * hunger) : value);
  const wonder = p.genes[g + G.curiosity] * novelty * (1 - 1.2 * caution);
  const u = (worth + wonder) * (0.5 + 0.5 * salience[c]);
  if (Math.abs(u) > Math.abs(p.goalU[i]) || p.goalRef[i] === kind[c] * 1e6 + ref[c]) {
    p.goalU[i] = Math.max(-1.6, Math.min(1.6, u));
    p.goalX[i] = px[c];
    p.goalZ[i] = pz[c];
    p.goalRef[i] = kind[c] * 1e6 + ref[c];
    if (kind[c] === LOOK.VIBRATION && worth > 0.15) {
      w.emit({ type: 'respond', id: p.id[i], source: p.vibFrom[i], signal: 2 + ref[c], x, z });
    }
  }
  if (cfg.placeCues) headForPlace(p, i, 0.15 + 0.95 * hunger);
}

/** Feature vector and cells for a stimulus seen at close range, without touching any agent. Used by probes. */
export function idealCells(w: World, fill: (f: Float32Array) => void): Uint8Array {
  const f = new Float32Array(NF);
  fill(f);
  f[F.LIGHT] = 0.2;
  const out = new Uint8Array(w.pop.k);
  w.kenyon.encode(f, out, 0);
  return out;
}
