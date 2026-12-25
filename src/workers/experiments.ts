import type { Replicate } from '../simulation/experiments/levels';
import { summarise, type Report } from '../simulation/experiments/report';
import type { Job, JobResult } from './experiment.worker';

/** Run one research level on several seeds in parallel. Resolves with the summary, or null if `signal` aborts it. */
export function runExperiment(
  id: string,
  seeds: number[],
  {
    source,
    onProgress,
    signal,
  }: { source?: ArrayBuffer; onProgress?: (done: number) => void; signal?: AbortSignal } = {},
): Promise<Report | null> {
  return new Promise((resolve, reject) => {
    const size = Math.max(1, Math.min(seeds.length, (navigator.hardwareConcurrency || 4) - 2, 6));
    const queue = [...seeds];
    const got = new Map<number, Replicate>();
    const pool = Array.from(
      { length: size },
      () => new Worker(new URL('./experiment.worker.ts', import.meta.url), { type: 'module' }),
    );
    const stop = () => pool.forEach((w) => w.terminate());
    signal?.addEventListener('abort', () => {
      stop();
      resolve(null);
    });
    pool.forEach((w) => {
      const next = () => {
        const seed = queue.shift();
        if (seed !== undefined) w.postMessage({ id, seed, source } satisfies Job);
      };
      w.onmessage = (e: MessageEvent<JobResult>) => {
        const { seed, result, error } = e.data;
        if (!result) {
          stop();
          reject(new Error(error));
          return;
        }
        got.set(seed, result);
        onProgress?.(got.size);
        if (got.size === seeds.length) {
          stop();
          resolve(
            summarise(
              id,
              seeds,
              seeds.map((s) => got.get(s)!),
            ),
          );
        } else next();
      };
      w.onerror = (e) => {
        stop();
        reject(new Error(e.message));
      };
      next();
    });
  });
}
