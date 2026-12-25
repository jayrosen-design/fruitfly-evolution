import { DEFAULT_CONFIG } from '../src/simulation/config';
import { World } from '../src/simulation/world';

/** Run a terrarium without rendering and print one line a day: npm run world -- <days> <seed>. */
const [days = 12, seed = 1] = process.argv.slice(2).map(Number);
const w = new World({ ...DEFAULT_CONFIG, seed });
const t0 = performance.now();
let agentSteps = 0;
for (let d = 1; d <= days; d++) {
  for (let n = 0; n < w.cfg.dayLength / w.cfg.dt; n++) {
    w.step();
    agentSteps += w.pop.count;
  }
  const p = w.pop;
  const rows = [...p.rows.slice(0, p.count)];
  const mean = (c: ArrayLike<number>) => rows.reduce((s, i) => s + c[i], 0) / Math.max(1, rows.length);
  const share = [0, 1, 2, 3, 4].map((m) =>
    (rows.filter((i) => p.mode[i] === m).length / Math.max(1, rows.length)).toFixed(2),
  );
  console.log(
    `day ${d} pop ${p.count} gen ${mean(p.generation).toFixed(1)} energy ${mean(p.energy).toFixed(2)} fruit ${w.fruit.length} ` +
      `births ${w.totals.births} deaths ${w.totals.deaths} starved ${w.totals.starved} meals ${mean(p.meals).toFixed(1)} signals ${mean(p.signals).toFixed(1)} presses ${mean(p.presses).toFixed(2)} modes ${share.join('/')}`,
  );
}
const s = (performance.now() - t0) / 1000;
console.log(
  `${agentSteps} agent-steps in ${s.toFixed(1)} s = ${Math.round(agentSteps / s)} per second; ${((days * w.cfg.dayLength) / s).toFixed(0)}x real time`,
);
