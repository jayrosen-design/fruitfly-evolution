import type { Population } from '../agents/population';

/** Neighbours an agent can keep in mind, as many as it can notice at once. */
export const CROWD = 12;

/**
 * Remember that a neighbour was seen feeding beside something, and compare with where the others were last seen.
 * Two sights count as the same thing when they share half of their memory cells. Sights of one light do and sights of
 * two lights do not, so nothing here needs a name for a light. Returns the share of remembered neighbours, this one
 * included, that were last seen at the same thing.
 */
export function shareOfCrowd(p: Population, i: number, neighbour: number, cells: Uint8Array): number {
  const o = i * CROWD;
  let slot = -1;
  for (let q = 0; q < CROWD; q++) if (p.crowdId[o + q] === neighbour) slot = q;
  if (slot < 0) {
    slot = p.crowdNext[i];
    p.crowdNext[i] = (slot + 1) % CROWD;
    p.crowdId[o + slot] = neighbour;
  }
  p.crowdCells.set(cells.subarray(0, p.k), (o + slot) * p.k);
  let here = 0;
  let all = 0;
  for (let q = 0; q < CROWD; q++) {
    if (!p.crowdId[o + q]) continue;
    const seen = p.crowdCells.subarray((o + q) * p.k, (o + q + 1) * p.k);
    let shared = 0;
    for (let n = 0; n < p.k; n++) if (seen.includes(cells[n])) shared++;
    all++;
    if (2 * shared >= p.k) here++;
  }
  return here / all;
}
