import type { Population } from '../agents/population';
import { NI, NO } from '../evolution/genome';

/** Leaky recurrent layer plus direct input-to-motor weights. All weights are inherited; none change in life. */
export function runController(p: Population, i: number): void {
  const { H, input, hidden, output, wSkip, wIn, wRec, wOut } = p;
  const xi = i * NI;
  const hi = i * H;
  const oi = i * NO;
  const wi = i * NI * H;
  const wr = i * H * H;
  for (let h = 0; h < H; h++) {
    let s = 0;
    for (let n = 0, w = wi + h * NI; n < NI; n++) s += wIn[w + n] * input[xi + n];
    for (let n = 0, w = wr + h * H; n < H; n++) s += wRec[w + n] * hidden[hi + n];
    scratch[h] = 0.5 * hidden[hi + h] + 0.5 * Math.tanh(s);
  }
  for (let h = 0; h < H; h++) hidden[hi + h] = scratch[h];
  for (let o = 0; o < NO; o++) {
    let s = 0;
    for (let n = 0, w = i * NI * NO + o * NI; n < NI; n++) s += wSkip[w + n] * input[xi + n];
    for (let h = 0, w = i * H * NO + o * H; h < H; h++) s += wOut[w + h] * hidden[hi + h];
    output[oi + o] = s;
  }
}

const scratch = new Float32Array(256);
