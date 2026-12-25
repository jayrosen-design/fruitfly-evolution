import { availableParallelism, cpus } from 'node:os';
import { DEFAULT_CONFIG } from '../src/simulation/config';
import { World } from '../src/simulation/world';

/**
 * How fast the engine runs with a given number of agents: npm run bench -- [agents ...]. One thread, no rendering.
 * Births and deaths are off so that the number holds, and the floor and the fruit grow with it.
 */
const sizes = process.argv.slice(2).map(Number).filter(Boolean);
console.log(
  `${cpus()[0].model}, ${availableParallelism()} threads available, one used, Node ${process.version}`,
);
console.log('agents  floor cm   ms per step (median, worst 5%)   times real time   agent-steps/s');
(sizes.length ? sizes : [160, 500, 1000, 2000, 5000, 10_000]).forEach((founders) => {
  const k = Math.sqrt(founders / DEFAULT_CONFIG.founders);
  const w = new World({
    ...DEFAULT_CONFIG,
    founders,
    maxAgents: founders,
    width: Math.round(DEFAULT_CONFIG.width * k),
    depth: Math.round(DEFAULT_CONFIG.depth * k),
    foodPerDay: (DEFAULT_CONFIG.foodPerDay * founders) / DEFAULT_CONFIG.founders,
    reproduction: false,
    mortality: false,
  });
  w.run(100);
  const took: number[] = [];
  const start = performance.now();
  while (took.length < 100 || (performance.now() - start < 4000 && took.length < 2000)) {
    const t = performance.now();
    w.step();
    took.push(performance.now() - t);
  }
  const mean = took.reduce((s, t) => s + t, 0) / took.length;
  took.sort((a, b) => a - b);
  const at = (q: number) => took[Math.floor(took.length * q)].toFixed(2);
  console.log(
    `${String(founders).padStart(6)}  ${`${w.cfg.width}x${w.cfg.depth}`.padEnd(9)}  ${`${at(0.5)}, ${at(0.95)}`.padEnd(31)}  ${((w.cfg.dt * 1000) / mean).toFixed(1).padStart(15)}  ${Math.round(
      (founders * 1000) / mean,
    )
      .toLocaleString('en')
      .padStart(14)}`,
  );
});
