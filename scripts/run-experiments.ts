import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { EXPERIMENTS, type Replicate } from '../src/simulation/experiments/levels';
import { summarise, type Report } from '../src/simulation/experiments/report';

/**
 * Run the research levels on naive founder populations.
 *   npm run experiments -- [--seeds 14] [--from 1000] [--only association,memory] [--set kcCount=32] [--out docs/results.json]
 */
const arg = (name: string, fallback: string) => {
  const k = process.argv.indexOf(`--${name}`);
  return k > 0 ? process.argv[k + 1] : fallback;
};

if (!isMainThread) {
  const cfg = Object.fromEntries(
    arg('set', '')
      .split(',')
      .filter(Boolean)
      .map((q) => q.split('='))
      .map(([k, v]) => [
        k,
        v === 'true' ? true : v === 'false' ? false : Number.isNaN(Number(v)) ? v : Number(v),
      ]),
  );
  parentPort!.on('message', ({ id, seed }: { id: string; seed: number }) => {
    parentPort!.postMessage({ id, seed, result: EXPERIMENTS.find((e) => e.id === id)!.run(seed, { cfg }) });
  });
} else {
  const n = Number(arg('seeds', '14'));
  const from = Number(arg('from', '1000'));
  const only = arg('only', '');
  const out = arg('out', '');
  const list = EXPERIMENTS.filter((e) => !only || only.split(',').includes(e.id));
  const jobs = list.flatMap((e) => Array.from({ length: n }, (_, k) => ({ id: e.id, seed: from + k })));
  const done = new Map<string, Map<number, Replicate>>(list.map((e) => [e.id, new Map()]));
  const t0 = performance.now();
  const reports: Report[] = [];
  let open = jobs.length;
  const workers = Array.from({ length: Math.min(availableParallelism(), jobs.length) }, () => {
    const w = new Worker(new URL(import.meta.url), {
      execArgv: ['--import', 'tsx'],
      argv: process.argv.slice(2),
    });
    const next = () => {
      const job = jobs.shift();
      if (job) w.postMessage(job);
    };
    w.on('message', ({ id, seed, result }: { id: string; seed: number; result: Replicate }) => {
      const got = done.get(id)!.set(seed, result);
      if (got.size === n) {
        const seeds = [...got.keys()].sort((x, y) => x - y);
        const r = summarise(
          id,
          seeds,
          seeds.map((s) => got.get(s)!),
        );
        reports.push(r);
        const e = EXPERIMENTS.find((q) => q.id === id)!;
        console.log(
          `${String(e.level).padStart(2)} ${e.title.padEnd(28)} ${r.meanA.toFixed(3)} vs ${r.meanB.toFixed(3)}  diff ${r.difference.toFixed(3)} [${r.ci.map((v) => v.toFixed(3)).join(', ')}]  p ${r.p.toFixed(4)}  d ${r.effectSize.toFixed(2)}  ${r.verdict}  ${Object.entries(
            r.notes,
          )
            .map(([k, v]) => `${k}: ${v.toFixed(2)}`)
            .join('; ')}`,
        );
      }
      if (--open) next();
      else {
        workers.forEach((q) => q.terminate());
        reports.sort(
          (x, y) => EXPERIMENTS.findIndex((e) => e.id === x.id) - EXPERIMENTS.findIndex((e) => e.id === y.id),
        );
        if (out) writeFileSync(out, `${JSON.stringify({ seeds: [from, from + n - 1], reports }, null, 1)}\n`);
        console.log(`${((performance.now() - t0) / 1000).toFixed(0)} s`);
      }
    });
    next();
    return w;
  });
}
