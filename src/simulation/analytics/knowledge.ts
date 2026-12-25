import type { SignalSpec } from '../communication/signals';
import { readValue } from '../neural/mushroomBody';
import { idealCells } from '../senses/attention';
import { encodeColour, encodeEdges, F } from '../senses/features';
import { SHAPE_HARMONICS, SHAPES } from '../senses/shapes';
import type { World } from '../world';

/** Value above which an average agent starts to approach (half of the founder caution gene). */
export const KNOWS = 0.125;

/** Learned value of a signal for each living agent, read from its synapses. Nothing in the world changes. */
export function valuesOf(w: World, spec: SignalSpec): Float32Array {
  const cells = idealCells(w, (f) => {
    encodeColour(f, spec.hue, spec.sat, spec.light);
    encodeEdges(f, SHAPE_HARMONICS[SHAPES.indexOf(spec.shape)], 0.3, 1);
    if (spec.flashes) f[F.FLASH + spec.flashes - 1] = 1;
    f[F.MOTION] = spec.motion === 'still' ? 0 : 0.8;
  });
  const p = w.pop;
  const out = new Float32Array(p.count);
  for (let n = 0; n < p.count; n++) out[n] = readValue(p, p.rows[n], cells, 0);
  return out;
}

export const shareKnowing = (values: ArrayLike<number>) => {
  let k = 0;
  for (let n = 0; n < values.length; n++) if (values[n] > KNOWS) k++;
  return values.length ? k / values.length : 0;
};
