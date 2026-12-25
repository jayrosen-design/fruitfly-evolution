import { hypot } from '../hypot';
import { LOG, MODE, type Population } from '../agents/population';
import { G, NC, NG, NI, NS, PRESS } from '../evolution/genome';
import type { World } from '../world';

const context = new Float32Array(NC);
const logit = new Float32Array(NS);
const listeners = new Int32Array(256);
/** Distance at which another agent's wing pulses can be felt. */
export const PULSE_RANGE = 7;

function readContext(w: World, i: number): void {
  const p = w.pop;
  context[0] = 1;
  context[1] = p.input[i * NI + 8];
  context[2] = p.mode[i] === MODE.FEED ? 1 : 0;
  context[3] = Math.max(0, p.fixValue[i]);
  context[4] = p.fixNovelty[i];
  context[5] = Math.min(1, p.neighbours[i] / 5);
  context[6] = Math.min(1, p.vibLevel[i]);
  context[7] = p.mode[i] !== MODE.FLY && w.terrain.tileAt(p.x[i], p.z[i]) >= 0 ? 1 : 0;
}

/** Memory cells of what was attended lately, and how strongly each still counts. */
const cues = { n: 0, cell: new Uint8Array(256), level: new Float32Array(256) };

function readCues(p: Population, i: number): void {
  cues.n = 0;
  for (let c = 0; c < p.K; c++) {
    const e = p.trace[i * p.K + c];
    if (e < 0.05) continue;
    cues.cell[cues.n] = c;
    // Scaled so that the cells of one thing seen close by weigh as much together as one circumstance.
    cues.level[cues.n++] = e / Math.sqrt(p.k);
  }
}

/** About once a second an agent may produce one signal. What it means, if anything, is not defined anywhere. */
export function maybeSignal(w: World, i: number): void {
  const p = w.pop;
  const o = i * NC * NS;
  readContext(w, i);
  if (w.cfg.attentiveSignals) readCues(p, i);
  else cues.n = 0;
  const q = i * p.K * NS;
  let total = 1;
  for (let s = 0; s < NS; s++) {
    if (s === PRESS && !context[7]) {
      logit[s] = 0;
      continue;
    }
    let v = 0;
    for (let c = 0; c < NC; c++)
      if (context[c]) v += context[c] * (p.signalInnate[o + c * NS + s] + p.signalLearned[o + c * NS + s]);
    for (let n = 0; n < cues.n; n++) v += cues.level[n] * p.cueLearned[q + cues.cell[n] * NS + s];
    // Pressing is available only on a tile, so it starts more likely there than free signals are anywhere.
    logit[s] = Math.exp(Math.min(6, s === PRESS ? v + 2 : v));
    total += logit[s];
  }
  let pick = w.rng.next() * total - 1;
  let chosen = -1;
  if (pick >= 0) for (chosen = 0; chosen < NS - 1 && (pick -= logit[chosen]) >= 0; chosen++);
  for (let s = 0; s < NS; s++) {
    if (s === PRESS && !context[7]) continue;
    const d = (chosen === s ? 1 : 0) - logit[s] / total;
    for (let c = 0; c < NC; c++) if (context[c]) p.signalTrace[o + c * NS + s] += context[c] * d;
    for (let n = 0; n < cues.n; n++) p.cueTrace[q + cues.cell[n] * NS + s] += cues.level[n] * d;
  }
  if (chosen < 0 || (chosen === PRESS && !context[7])) return;
  if (chosen !== PRESS && !w.cfg.communication) return;
  p.signals[i]++;
  p.energy[i] -= 0.0008;
  p.lastEmission[i] = chosen + 1;
  p.lastEmissionTime[i] = w.time;
  const x = p.x[i];
  const z = p.z[i];
  const since = w.time - p.lastReward[i];
  const state = context[2] ? 0 : since < 12 ? 1 : context[7] ? 4 : context[1] > 0.45 ? 2 : 3;
  if (chosen === PRESS) {
    const tile = w.terrain.tileAt(x, z);
    w.tileLit[tile] = w.time + 3;
    p.presses[i]++;
    p.note(i, w.time, LOG.PRESS, tile);
    w.emit({ type: 'press', id: p.id[i], tile, x, z });
  } else if (chosen < 3) {
    w.fields.add(chosen + 1, x, z, 1.2);
  } else {
    vibrate(w, x, z, chosen - 2, PULSE_RANGE, 1, i);
  }
  w.emit({ type: 'signal', id: p.id[i], signal: chosen, state, x, z });
}

/** Pulses spread through air and surface. Side of the barrier matters; line of sight does not. */
export function vibrate(
  w: World,
  x: number,
  z: number,
  pulses: number,
  range: number,
  strength: number,
  from: number,
): void {
  const p = w.pop;
  const m = w.hash.near(p, x, z, range, listeners);
  for (let q = 0; q < m; q++) {
    const j = listeners[q];
    if (j === from || (w.cfg.barrier !== 'none' && x * p.x[j] < 0)) continue;
    const level = strength * (1 - (0.8 * hypot(p.x[j] - x, p.z[j] - z)) / range);
    if (level < p.vibLevel[j] * 0.6) continue;
    p.vibLevel[j] = Math.min(1, level);
    p.vibPulses[j] = pulses;
    p.vibX[j] = x + w.rng.sym();
    p.vibZ[j] = z + w.rng.sym();
    p.vibTime[j] = w.time;
    p.vibFrom[j] = from >= 0 ? p.id[from] : 0;
    p.heard[j * NS + 2 + pulses] = Math.min(1, p.heard[j * NS + 2 + pulses] + level);
  }
}

/** Reinforce whichever recent signals this agent produced, and copy those it heard, while it is being rewarded. */
export function reinforceSignals(
  p: Population,
  i: number,
  reward: number,
  dt: number,
  social: boolean,
): void {
  const o = i * NC * NS;
  const g = i * NG;
  const surprise = reward - p.rewardMean[i];
  const own = p.genes[g + G.operantRate] * surprise * dt;
  const width = p.cueLearned.length / p.cap;
  for (let k = i * width; k < (i + 1) * width; k++)
    p.cueLearned[k] = Math.max(-3, Math.min(4, p.cueLearned[k] + own * p.cueTrace[k]));
  // Copying is conformist: a signal heard more than its fair share is strengthened and a rarer one is weakened.
  const copy = social ? p.genes[g + G.imitation] * reward * dt * 0.5 : 0;
  let total = 1e-6;
  for (let s = 0; s < PRESS; s++) total += p.heard[i * NS + s];
  for (let c = 0; c < NC; c++) {
    const here = c === 2 ? 1 : 0;
    for (let s = 0; s < NS; s++) {
      const k = o + c * NS + s;
      let v = p.signalLearned[k] + own * p.signalTrace[k];
      if (here && s < PRESS) v += copy * Math.min(1, total) * (p.heard[i * NS + s] / total - 1 / PRESS);
      p.signalLearned[k] = Math.max(-3, Math.min(4, v));
    }
  }
}

/** Chemicals are heard by being smelled. */
export function smellSignals(w: World, i: number, dt: number, probe: Float32Array): void {
  const p = w.pop;
  const h = i * NS;
  const keep = Math.exp(-dt / 6);
  for (let s = 0; s < NS; s++) p.heard[h + s] *= keep;
  if (!w.cfg.communication) return;
  for (let c = 1; c <= 3; c++) {
    w.fields.probe(c, p.x[i], p.z[i], probe);
    if (probe[0] > 0.1) p.heard[h + c - 1] = Math.max(p.heard[h + c - 1], Math.min(1, probe[0]));
  }
}
