import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';

/**
 * Runs `job` for every condition and seed, one process thread per core, and returns the rows of each condition in the
 * order of the seeds. The calling script is loaded again in each thread, so it must call this before anything else runs.
 */
export async function pool<T>(
  script: string,
  conditions: string[],
  seeds: number[],
  job: (condition: string, seed: number) => T,
): Promise<Map<string, T[]>> {
  if (!isMainThread) {
    parentPort!.on('message', ([c, s]: [string, number]) => parentPort!.postMessage([c, s, job(c, s)]));
    return new Promise(() => {});
  }
  const jobs = seeds.flatMap((s) => conditions.map((c): [string, number] => [c, s]));
  const got = new Map(conditions.map((c) => [c, new Map<number, T>()]));
  let open = jobs.length;
  const workers: Worker[] = [];
  await new Promise<void>((resolve, reject) => {
    for (let k = 0; k < Math.min(availableParallelism(), jobs.length); k++) {
      const w = new Worker(new URL(script), { execArgv: ['--import', 'tsx'], argv: process.argv.slice(2) });
      const next = () => {
        const j = jobs.shift();
        if (j) w.postMessage(j);
      };
      w.on('error', reject);
      w.on('message', ([c, s, row]: [string, number, T]) => {
        got.get(c)!.set(s, row);
        if (--open) next();
        else resolve();
      });
      workers.push(w);
      next();
    }
  });
  await Promise.all(workers.map((w) => w.terminate()));
  return new Map(conditions.map((c) => [c, seeds.map((s) => got.get(c)!.get(s)!)]));
}

export const option = (name: string, fallback: string) => {
  const k = process.argv.indexOf(`--${name}`);
  return k > 0 ? process.argv[k + 1] : fallback;
};
