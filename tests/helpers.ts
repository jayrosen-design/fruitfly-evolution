import { DEFAULT_CONFIG, type SimConfig } from '../src/simulation/config';
import { saveWorld } from '../src/simulation/persistence/serialize';
import type { World } from '../src/simulation/world';

/** Every number a world holds, folded into one. Two worlds agree only if every column, field and generator agrees. */
export function fingerprint(w: World): string {
  let h = 0x811c9dc5;
  new Uint8Array(saveWorld(w)).forEach((b) => {
    h = Math.imul(h ^ b, 0x01000193);
  });
  return (h >>> 0).toString(16);
}

export const small = (change: Partial<SimConfig> = {}): SimConfig => ({
  ...DEFAULT_CONFIG,
  founders: 60,
  maxAgents: 160,
  foodPerDay: 80,
  seed: 42,
  ...change,
});

export const living = (w: World): number[] => [...w.pop.rows.slice(0, w.pop.count)];
