# Experiments

All data here are synthetic. They come from the simulation in this repository and from nowhere else.

## Rules that every experiment follows

- **A world is one observation.** Agents in one world influence each other, so they are never counted as independent.
- **Each seed runs both conditions** with the same founders, arena and schedule.
- **The measure is approach above sham.** An exact copy of the world runs without the signal. Visits that would have happened anyway are subtracted.
- **Tests are without food**, at places not used in training.
- **The test is a one-sided sign-flip permutation test** on the differences between conditions, with a bootstrap 95% interval. *Supported* needs p < 0.05 and a difference at least as large as a minimum written into the experiment beforehand. Fewer than six worlds give no verdict.
- **Designs were developed on seeds 1 to 30.** The results below use seeds 1000 to 1013, which were not used for that.

## The twelve levels

Fourteen worlds each. Raw values are in [docs/results.json](docs/results.json).

| Level | Compared | Mean | Control | Difference [95% interval] | p | Verdict |
|---|---|---|---|---|---|---|
| 1 Attention | Unfamiliar signal, repeated signal | 0.233 | 0.008 | 0.225 [0.179, 0.268] | 0.0001 | Supported |
| 2 Association | Light paired with sugar, truly random control | 0.569 | 0.232 | 0.337 [0.284, 0.388] | 0.0001 | Supported |
| 3 Memory | The same, one day later | 0.547 | 0.234 | 0.313 [0.263, 0.368] | 0.0001 | Supported |
| 4 Generalisation | The same, new landscape at dusk, smaller signal | 0.525 | 0.218 | 0.307 [0.239, 0.377] | 0.0001 | Supported |
| 5 Discrimination | Rewarded signal, unrewarded signal | 0.584 | 0.332 | 0.251 [0.194, 0.309] | 0.0001 | Supported |
| 6 Choice | Preference for the rewarded signal, trained and control | 0.547 | 0.059 | 0.488 [0.394, 0.598] | 0.0001 | Supported |
| 7 Social learning | Watched others feed at the signal, watched them without food | 0.145 | 0.023 | 0.122 [0.078, 0.172] | 0.0001 | Supported |
| 8 Cultural transmission | Fourth generation, social learning on and off | -0.045 | 0.001 | -0.046 [-0.106, 0.025] | 0.895 | **Not supported** |
| 9 Reciprocal | Presses answered, yoked control | 67.0 | 40.3 | 26.6 [10.2, 42.1] | 0.0032 | Supported |
| 10 Composition | Unfamiliar combination, better of its two parts | 0.343 | 0.425 | -0.081 [-0.139, -0.033] | 0.999 | **Not supported** |
| 11 Displacement | Signal about food out of sight, unrelated signal | -0.019 | -0.013 | -0.005 [-0.028, 0.017] | 0.680 | **Not supported** |
| 12 First contact | Presses under "yes" light, presses under "no" light | 6.4 | 6.8 | -0.4 [-2.3, 0.8] | 0.590 | **Not supported** |

Levels 1 to 8, 10 and 11 are shares of agents. Levels 9 and 12 are presses of one tile per agent per hour. The smallest possible p in these runs is about 0.0001. Twelve tests were run; the eight supported ones also pass a Holm correction for twelve.

What the numbers do not say:

- **Level 2.** The control is not at zero. Chance pairings and resemblance to the sugar drop give the light some value. Trained agents also approach a light they were never trained on (0.34), so part of what they learned is "lights are good". Level 5 is the stricter test. Control agents also eat less, because random drops are harder to find.
- **Level 7.** Observers receive reinforcement when they see another agent feed. That mechanism is built in. The result shows that it is enough to pass on a preference once, not that imitation evolved.
- **Level 9.** Agents press a tile that pays. This is operant learning with a human in the loop. It is not a conversation.

### The four that failed

- **Cultural transmission.** Founders prefer their trained signal by 0.37. Four generations later nothing of it is left. One observed meal teaches much less than a real one, and the loss compounds.
- **Composition.** Agents approach the new combination (0.34) more than a combination that shares nothing with their training (0.14), but less than the better of the two parts they know (0.43). That fits partial resemblance, not combination.
- **Displacement.** Agents go to the signal. They do not go to the place it stood for. The controller has no way to link a signal to a remembered place.
- **First contact.** Agents press as often under "no" as under "yes". The two lights carry 0.004 bits about pressing. The policy that chooses signals sees eight coarse contexts, such as being hungry or attending to something valued. None of them says which light is on.

The last two probably follow from the design of the brain, and would then need a different one rather than more training. That has not been tested.

## How small can the brain be?

Levels 2 and 5 were repeated with different numbers of memory cells, on seeds 6001 to 6014. Values are in [docs/complexity.json](docs/complexity.json).

| Memory cells (active at once) | Association, difference | Discrimination, difference | Approach to an untrained light |
|---|---|---|---|
| 8 (2) | 0.291, supported | 0.067, not supported | 0.50 |
| 16 (2) | 0.210, supported | 0.090, not supported | 0.42 |
| 32 (2) | 0.254, supported | 0.118, supported | 0.40 |
| 64 (4) | 0.267, supported | 0.157, supported | 0.31 |
| 128 (8), the default | 0.182, supported | 0.181, supported | 0.34 |
| 256 (15) | 0.205, supported | 0.197, supported | 0.38 |

Eight cells are enough to learn that lights are good. Those agents approach the trained light and an untrained one equally often (0.50 each). Telling two lights apart reaches the minimum effect of 0.1 from 32 cells. The step between 16 and 32 depends on that threshold: at 8 and 16 cells a smaller difference is present with p below 0.05. This was one sweep and has not been repeated.

## The lesson in the terrarium

*Run a full lesson* teaches a light in a living population, where agents are born, die and find other food. It is harder than a bench experiment.

| | Learning on | Learning off |
|---|---|---|
| Worlds (seeds 4001 to 4024) | 24 | 24 |
| Supported association | **18** | **0** |
| Attraction, cause unknown | 5 | 0 |
| Not supported | 1 | 24 |
| Mean approach to the light, afterwards | 9.3% | 3.3% |
| In the copy without the light | 1.4% | 2.0% |
| Agents starved during the lesson | 79 | 86 |

Values are in [docs/lesson.json](docs/lesson.json).

**The first version failed.** It ran 5 tests, 14 pairings and 8 tests while fruit kept falling, and it was supported in 1 of 12 worlds. Agents were full, and stray fruit lay near the test places. Two things changed: food is now withheld during tests, and a permutation test against showings from before the teaching replaced a fixed margin of five points. That version was supported in 7 of 12 new worlds (seeds 3001 to 3012). The number of trials was then raised to 8, 18 and 8, which was supported in 10 of 12 development worlds, and the table above is its only run on seeds 4001 to 4024. Eighteen of those worlds were run first and the last six afterwards, to reach the number planned.

## Reading the dictionary

| Status | Meaning |
|---|---|
| Collecting | Fewer than five tests without food |
| Correlation only | Agents came, but food was there too |
| Attraction, cause unknown | They approach it, but it was not shown often enough before teaching, or the rise could be chance |
| Supported association | They approach it without food, above the copy and above what they did before |
| Generalised association | The same, at places away from every pairing |
| Not supported | No reliable approach, or less than five points |

Your proposed meaning is stored beside the evidence. It never changes the status.

## Discoveries

The journal watches for ten kinds of event. Each has a written criterion, a minimum effect and a test, by permutation or a normal approximation, at a threshold near 0.001. Each must hold twice, at least 40 simulated seconds apart, and lists other explanations. Tests are repeated as data arrive, which makes false alarms more likely than a single p suggests, so read an entry as a reason to run a controlled experiment. Its button does that. A test in `tests/acceptance.test.ts` runs a world in which learning, observation and signalling are off, and requires that no finding about them appears. That is one world, not a measured false alarm rate.

## Add an experiment

An experiment is an object in [`src/simulation/experiments/levels.ts`](src/simulation/experiments/levels.ts). The interface, the parallel runner, the statistics and the command line pick it up from there.

```ts
{
  id: 'flashing',
  level: 13,
  title: 'Flashing',
  question: 'Does a flashing signal teach faster?',
  design: 'One sentence a reader can check against the code.',
  a: 'Flashing', // support requires a to exceed b
  b: 'Steady',
  unit: 'approach above sham',
  minEffect: 0.1, // decide this before looking at results
  cautions: ['What a positive result would not show.'],
  run: (seed, options = {}) => {
    const measure = (spec: SignalSpec) => {
      const lab = bench(seed, options);
      lab.train(spec, { paired: true, trials: 4 });
      lab.deprive();
      return lab.probe(spec);
    };
    return { a: measure(signal('circle', 230, { flashes: 2 })), b: measure(signal('circle', 230)) };
  },
}
```

| Tool | What it does |
|---|---|
| `new Lab(seed, overrides)` | A bare arena with a fixed population |
| `Lab.from(world, seed)` | The same, with agents taken from a terrarium |
| `lab.show`, `lab.food`, `lab.clear`, `lab.deprive`, `lab.run` | One step of a procedure |
| `lab.train(spec, { paired, trials })` | Conditioning, or its truly random control |
| `lab.probe(spec, { seconds, spots, tag })` | Approach above sham at unfamiliar places. The world is left as it was |
| `transplant(world, rows, cfg)` | Move agents, with their memories, to another world |

```
npm run experiments -- --only flashing --from 1 --seeds 14                    # develop
npm run experiments -- --only flashing --from 7001 --seeds 14 --out my.json   # report
npm run experiments -- --only association --set kcCount=32,socialLearning=false
```

Agents rest after a meal. Ten seconds after training only 26% reach a light that 61% reach fifteen seconds later, so wait before testing.
