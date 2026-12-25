import { EXPERIMENTS, type Replicate } from '../simulation/experiments/levels';
import { loadWorld } from '../simulation/persistence/serialize';

export interface Job {
  id: string;
  seed: number;
  /** A saved terrarium to draw the agents from. Without it they are naive founders. */
  source?: ArrayBuffer;
}
export interface JobResult {
  id: string;
  seed: number;
  result?: Replicate;
  error?: string;
}

self.onmessage = (e: MessageEvent<Job>) => {
  const { id, seed, source } = e.data;
  try {
    const result = EXPERIMENTS.find((q) => q.id === id)!.run(seed, {
      source: source && loadWorld(source).world,
    });
    self.postMessage({ id, seed, result } satisfies JobResult);
  } catch (error) {
    self.postMessage({
      id,
      seed,
      error: error instanceof Error ? error.message : String(error),
    } satisfies JobResult);
  }
};
