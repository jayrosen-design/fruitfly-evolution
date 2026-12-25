/**
 * How often does the teaching session offered in Rosetta reach a clear answer, and how often does it do so when
 * agents cannot learn? One full terrarium for each seed, with births, deaths and other fruit as in the application.
 *
 *   npx tsx scripts/run-lesson.ts [first seed] [worlds] [on|off]
 */
import { assess } from '../src/simulation/analytics/rosetta';
import { BLUE_TRIANGLE } from '../src/simulation/communication/signals';
import { DEFAULT_CONFIG } from '../src/simulation/config';
import { FULL_LESSON } from '../src/simulation/experiments/lesson';
import { Laboratory } from '../src/simulation/laboratory';
import { World } from '../src/simulation/world';

const first = Number(process.argv[2] ?? 4001);
const worlds = Number(process.argv[3] ?? 12);
const learning = process.argv[4] !== 'off';

for (let seed = first; seed < first + worlds; seed++) {
  const lab = new Laboratory(new World({ ...DEFAULT_CONFIG, seed, learning }));
  lab.run(100);
  lab.teach({ spec: BLUE_TRIANGLE, ...FULL_LESSON });
  while (lab.teaching) lab.step();
  lab.run(20);
  const { human } = lab.rosetta.data;
  const a = assess(human[0], human);
  const row = {
    seed,
    learning,
    status: a.status,
    tests: a.probes,
    response: a.response,
    baseline: a.baseline,
    before: a.before,
    p: a.p,
    learnedP: a.learnedP,
    starved: lab.society.data.history.reduce((t, m) => t + m.starved, 0),
    population: lab.world.pop.count,
  };
  process.stdout.write(`${JSON.stringify(row)}\n`);
}
