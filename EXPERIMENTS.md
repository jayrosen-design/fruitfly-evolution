# Experiments

All data here are synthetic. They come from the simulation in this repository and from nowhere else.

## Rules that every experiment follows

- **A world is one observation.** Agents in one world influence each other, so they are never counted as independent.
- **Each seed runs both conditions** with the same founders, arena and schedule.
- **The measure is approach above sham.** An exact copy of the world runs without the signal. Visits that would have happened anyway are subtracted.
- **Tests are without food**, at places not used in training.
- **The test is a one-sided sign-flip permutation test** on the differences between conditions, with a bootstrap 95% interval. *Supported* needs p < 0.05 and a difference at least as large as a minimum written into the experiment beforehand. Fewer than six worlds give no verdict.
- **Designs were developed on seeds 1 to 30.** The results below use other seeds, named in each section.

## The twelve levels

Fourteen worlds each, seeds 1000 to 1013. Raw values are in [docs/results.json](docs/results.json). Version 0.1.0 used the same seeds and designs, but its agents could overlook neighbours in a crowd. After that was corrected everything was run again, and every verdict stayed the same.

| Level | Compared | Mean | Control | Difference [95% interval] | p | Verdict |
|---|---|---|---|---|---|---|
| 1 Attention | Unfamiliar signal, repeated signal | 0.232 | 0.006 | 0.226 [0.179, 0.271] | 0.0001 | Supported |
| 2 Association | Light paired with sugar, truly random control | 0.592 | 0.264 | 0.328 [0.256, 0.406] | 0.0001 | Supported |
| 3 Memory | The same, one day later | 0.557 | 0.232 | 0.325 [0.256, 0.399] | 0.0001 | Supported |
| 4 Generalisation | The same, new landscape at dusk, smaller signal | 0.562 | 0.252 | 0.310 [0.261, 0.362] | 0.0001 | Supported |
| 5 Discrimination | Rewarded signal, unrewarded signal | 0.585 | 0.350 | 0.235 [0.192, 0.283] | 0.0001 | Supported |
| 6 Choice | Preference for the rewarded signal, trained and control | 0.540 | 0.128 | 0.412 [0.315, 0.509] | 0.0001 | Supported |
| 7 Social learning | Watched others feed at the signal, watched them without food | 0.220 | 0.019 | 0.201 [0.157, 0.242] | 0.0001 | Supported |
| 8 Cultural transmission | Fourth generation, social learning on and off | -0.067 | 0.006 | -0.073 [-0.137, -0.015] | 0.978 | **Not supported** |
| 9 Reciprocal | Presses answered, yoked control | 87.0 | 47.2 | 39.8 [3.8, 81.0] | 0.027 | Supported |
| 10 Composition | Unfamiliar combination, better of its two parts | 0.313 | 0.380 | -0.067 [-0.124, -0.011] | 0.977 | **Not supported** |
| 11 Displacement | Signal about food out of sight, unrelated signal | -0.001 | 0.005 | -0.005 [-0.036, 0.026] | 0.630 | **Not supported** |
| 12 First contact | Presses under "yes" light, presses under "no" light | 8.4 | 7.5 | 0.9 [-0.04, 2.0] | 0.061 | **Not supported** |

Levels 1 to 8, 10 and 11 are shares of agents. Levels 9 and 12 are presses of one tile per agent per hour. The smallest possible p in these runs is about 0.0001. Twelve tests were run. Levels 1 to 7 also pass a Holm correction for twelve. Level 9 does not, so it was repeated once on 28 new worlds (seeds 12001 to 12028): 86.5 presses against 49.8, a difference of 36.7 [19.7, 58.1], p = 0.0001 ([docs/reciprocal.json](docs/reciprocal.json)).

What the numbers do not say:

- **Level 2.** The control is not at zero. Chance pairings and resemblance to the sugar drop give the light some value. Trained agents also approach a light they were never trained on (0.37), so part of what they learned is "lights are good". Level 5 is the stricter test. Control agents also eat less, because random drops are harder to find.
- **Level 7.** Observers receive reinforcement when they see another agent feed. That mechanism is built in. The result shows that it is enough to pass on a preference once, not that imitation evolved.
- **Level 9.** Agents press a tile that pays. This is operant learning with a human in the loop. It is not a conversation.

### The four that failed

- **Cultural transmission.** Founders prefer their trained signal by 0.38. Four generations later nothing of it is left. It does not fade. It is lost at the first handover, for reasons given in the next section. A learner that follows the majority [can keep one alive](#a-learner-that-follows-the-majority), though not in level 8 itself.
- **Composition.** Agents approach the new combination (0.31) more than a combination that shares nothing with their training (0.12), but less than the better of the two parts they know (0.38). That fits partial resemblance, not combination.
- **Displacement.** Agents go to the signal. They do not go to the place it stood for. In development worlds only 4 to 10% of them remembered that place after the training, because the light had kept them at the other end. Teaching them better [does not help](#levels-11-and-12-with-better-teaching), because the light then draws them away from the food.
- **First contact.** Agents press nearly as often under "no" as under "yes". The two lights carry 0.006 bits about pressing. The policy that chooses signals sees eight coarse contexts, such as being hungry or attending to something valued. None of them says which light is on.

## Why a preference does not survive

Level 8 was repeated with one thing changed at a time, in 14 worlds each (seeds 8001 to 8014). Observers watch a generation that feeds at two lights, then become the next one. The numbers are the preference for the founders' light. Values are in [docs/transmission.json](docs/transmission.json).

| Changed | Founders | After one handover | After four [95% interval] | p |
|---|---|---|---|---|
| Nothing (level 8) | 0.41 | -0.02 | 0.03 [-0.02, 0.09] | 0.13 |
| Nobody learns by watching | 0.31 | -0.02 | 0.00 [-0.02, 0.03] | 0.41 |
| Three times as many demonstrations | 0.41 | -0.03 | 0.04 [-0.00, 0.09] | 0.048 |
| Watching teaches as much as eating | 0.41 | -0.04 | -0.05 [-0.13, 0.02] | 0.88 |
| Generations overlap | 0.41 | 0.01 | 0.01 [-0.07, 0.09] | 0.38 |
| Remedy: demonstrators keep their preference | 0.41 | 0.01 | 0.05 [0.00, 0.09] | 0.034 |
| Remedy: observers credit the light beside the eater | 0.50 | -0.01 | 0.03 [-0.04, 0.09] | 0.22 |
| Remedy: lights share one prediction error | 0.46 | 0.04 | -0.02 [-0.08, 0.04] | 0.71 |
| Remedy: observers follow the majority | 0.50 | -0.02 | -0.01 [-0.09, 0.05] | 0.63 |
| All remedies together, with twice as many demonstrations | 0.57 | 0.00 | 0.00 [-0.08, 0.07] | 0.49 |
| *Food at one light only* | 0.41 | 0.12 | 0.07 [0.03, 0.12] | 0.0045 |

**No remedy worked.** The smallest effect that counts is 0.05, as in level 8, and none reaches it with p below 0.05. Two have p just under 0.05, but nothing in the generations before, and among this many comparisons that happens by chance. The last row is a check and not a tradition: the experimenter decides every time where the food is.

The variations named in the roadmap, more demonstrations, stronger learning and overlap, change little. Three things explain why:

1. **The demonstrators stop showing the preference.** Both lights give food, so after a few meals the founders value both. They took 50.5% of their meals at their own light. With their learning frozen it was 64%.
2. **Watching teaches how good a light is, not how many chose it.** Someone eating at either light raises its value, and after one handover in level 8 both lights were worth the same (0.26 each). A demonstration that is 60 to 40 therefore teaches two good lights, and more or stronger watching teaches the same more firmly.
3. **Credit is smeared.** An observer credits whatever it saw in the last few seconds, not the light beside the eater.

The second is the deepest. Below, observers watched a single generation whose food was at the first light in a fixed share of trials:

| Share of meals at the first light | Preference of the observers | The same, crediting the light beside the eater |
|---|---|---|
| 0.58 | -0.01 | 0.01 |
| 0.73 | 0.07 | 0.12 |
| 0.86 | 0.05 | 0.19 |
| 1.00 | 0.10 | 0.35 |

To last, a preference has to come back at full strength after each handover. Founders with a preference of 0.5 take about 65% of their meals at their light, and a demonstration of that kind returns 0.12 at best, about a quarter. A lasting arbitrary tradition would need learners that amplify what most others do. Following the majority was meant to do that and failed, probably because an observer seldom has eaters at both lights in view at once: 13 to 32% of the time in development worlds. The next section removes that limit.

## A learner that follows the majority

With the switch `crowd` an agent remembers, for the last dozen neighbours it saw feeding, what lay beside each when it was last seen. It then credits the light beside an eater in full if most of those neighbours were last seen there, and counts against it if they were a minority. **The rule to follow the majority is built in.** The question is whether it is enough to keep a tradition alive, not whether agents would come to follow majorities by themselves.

Development worlds showed that a second thing was in the way. An agent notices its nearest dozen neighbours, and in level 8 nine or ten of those are fellow observers. In 1,336 looks in three worlds the eater watched was always the one on the observer's own side, so nobody could tell which crowd was larger. The chains below therefore let six observers watch at a time and not all 24. Demonstrators are also put at random places before each trial, and keep the preference they came with.

All tests were run once on 28 unused worlds (seeds 14001 to 14028), with thresholds fixed before. Values are in [docs/crowd.json](docs/crowd.json).

| Test | Result | Compared with | Difference [95% interval] | p | Verdict |
|---|---|---|---|---|---|
| Four generations | 0.16 | 0.00 when nobody watches | 0.15 [0.08, 0.23] | 0.0001 | Supported |
| Ten generations | 0.10 | zero | 0.10 [0.03, 0.17] | 0.0046 | Supported |
| Two chains of one world, founders taught different lights: do they still differ the same way from generation 7 to 10? | 0.042 | zero | 0.042 [0.021, 0.067] | < 0.0001 | Supported |
| A crowd with 65 in 100 at one light, all observers at once | 0.11 | 0.06 without the memory | 0.06 [-0.00, 0.12] | 0.040 | **Not supported**, 0.1 was needed |
| Level 8, unchanged | 0.02 | -0.01 when nobody watches | 0.03 [-0.02, 0.07] | 0.15 | **Not supported** |

**A preference can outlive its founders, but it fades.** It starts at 0.47, falls to 0.21 at the first handover and then slowly to 0.10 in the tenth generation. Of 56 chains, 32 still preferred the founders' light by more than 0.1 at that point, 16 had no clear preference and 8 had gone over to the other light. When nobody watched, none of 28 chains had a preference beyond 0.1 after four generations. That was not run for ten. Two chains of the same world did not lean the same way, so the preference comes from the founders and not from an inborn liking.

What it takes, with one thing removed at a time. The reduced versions were part of the run. Comparing each with the full one was decided afterwards, so the last two columns are exploratory. The p values are two-sided and corrected for five comparisons.

| Removed | Fourth generation | Lost by removing it [95% interval] | p, corrected |
|---|---|---|---|
| Nothing | 0.16 | | |
| Watching in small groups | 0.00 | 0.15 [0.08, 0.23] | 0.006 |
| The majority rule, meals count by the share of neighbours | 0.02 | 0.14 [0.07, 0.21] | 0.006 |
| Random starting places, demonstrators start where they last ate | 0.04 | 0.11 [0.03, 0.20] | 0.051 |
| The memory of neighbours | 0.05 | 0.11 [0.03, 0.20] | 0.054 |
| Demonstrators keeping their preference, they go on learning from their meals | 0.21 | -0.05 [-0.13, 0.03] | 0.24 |

- Small groups and the majority rule are needed. For the next two the evidence is just short of the usual limit after correction.
- The last one is **not** needed, against what the previous section suggested. Without it the preference lasts just as well.
- Level 8 still fails, probably for two reasons. Its observers stand so close together that each notices mostly other observers. And its demonstrators begin each trial where they last ate, which is where the other light now is, because the lights change sides.
- The failed test of a mixed crowd let all observers watch at once. That is probably why it failed, and it has not been repeated.
- The design was found on development worlds after other versions had failed there: more trials, nearer lights, counting meals and not neighbours.

```
npm run crowd -- --from 1 --seeds 4
npm run experiments -- --only culture --set crowd=majority
```

## Can they tell two people apart?

Two scripted humans take turns. One always brings food, the other in one showing of three. They differ in one respect only. In the control both bring the same total equally often. Fourteen worlds each, smallest effect 0.1. Values are in [docs/people.json](docs/people.json).

| They differ in | Preference for the reliable one | Control | Difference [95% interval] | p | Verdict |
|---|---|---|---|---|---|
| The light they show | 0.29 | -0.06 | 0.34 [0.23, 0.45] | 0.0001 | Supported |
| How often it flashes | 0.19 | -0.10 | 0.29 [0.19, 0.39] | 0.0002 | Supported |
| Where they show it | 0.01 | 0.04 | -0.04 [-0.13, 0.07] | 0.77 | **Not supported** |
| Day or night | -0.10 | -0.05 | -0.06 [-0.12, 0.00] | 0.95 | **Not supported** |

A fifth test asks whether they know a person behind the lights. Each human had two unrelated lights. Then one of them stopped bringing food with the first. If the lights of one person belonged together, the second should lose value too. The first did (0.28 [0.21, 0.35], p = 0.0001). The second did not (0.00 [-0.09, 0.10], p = 0.46).

So agents tell people apart by what their signals look like, and in no other way that was tested. **They know lights, not people.** Two humans who use the same light are one to them.

The seeds are 9001 to 9014, and 9101 to 9114 for the place. That condition was run twice, because in its first run many agents began the test already standing at one of the two places. That run was not supported either (-0.15, p = 0.89).

## Two changes to the brain

Levels 11 and 12 ask for something the brain cannot do. Two switches add it. Both are off by default, so that all other results stay as they are.

- `placeCues`: what is seen shortly before a meal is linked to the remembered place of that meal, and brings the place to mind later.
- `attentiveSignals`: the chance of each signal can depend on what was looked at lately, and signals that bring nothing count too.

Each was tested against the same brain without it, in 14 worlds (seeds 11001 to 11014), in a situation where agents meet the thing to be learned often enough. The smallest effects that count, 0.1 and one press a minute, were set after development runs and before these. Values are in [docs/brains.json](docs/brains.json).

| Test | With | Without | Difference [95% interval] | p | Verdict |
|---|---|---|---|---|---|
| Two lights appear in the same spot. Which one it is says at which side food lies. First visits to the right side, minus the wrong one | 0.10 | -0.01 | 0.11 [0.07, 0.14] | 0.0001 | Supported |
| Pressing any tile pays under one light and not under another. Presses a minute on a tile, minus the other light | 1.03 | -0.30 | 1.33 [0.58, 2.26] | 0.0018 | Supported |

Both were repeated on 28 new worlds (seeds 16001 to 16028) and held: 0.11 [0.09, 0.13], p < 0.0001, and 1.17 [0.55, 1.82], p = 0.0011.

- **The first is small.** It is above zero in all 14 worlds and only just reaches the smallest effect that counts. Only 26% of agents remembered both sides. It is an association between a light and a place, learned by trial and error. It is not one agent telling another about something out of sight.
- **The second is very small.** It is above zero in 12 of 14 worlds. Agents press 16.7 times a minute under the light that pays and 15.7 under the other, after about 675 paid presses each.
- **Levels 11 and 12 themselves still fail** with the switches on: -0.02 (p = 0.76) and 0.8 presses (p = 0.21).

```
npm run brains -- --from 1 --seeds 8
npm run experiments -- --only displacement --set placeCues=true
```

### Levels 11 and 12 with better teaching

In level 11 few agents ever find the hidden food, and in level 12 there is about one paid press for every three agents. Perhaps the brain was able and the teaching too poor. It was not so. Both were run on 28 unused worlds (seeds 15001 to 15028) with the switches on and thresholds fixed before. Values are in [docs/taught.json](docs/taught.json).

| Test | Result | Control | Difference [95% interval] | p | Verdict |
|---|---|---|---|---|---|
| Level 11. Agents start in the middle, for longer, and find five drops. Visits to the food's place caused by the light | -0.23 | -0.18 when the light announced nothing | -0.04 [-0.08, -0.00] | 0.98 | **Not supported** |
| Level 12. Every press of the one tile is answered, for 150 minutes. Presses a minute on it under its light, minus the other | 1.1 | 1.8 with the switch off | -0.6 [-2.3, 1.1] | 0.77 | **Not supported** |

- **Level 11.** 65% of the agents remembered the place. But the light *lowered* visits to it, from 33% of agents to 10%. Whatever is seen before food becomes attractive itself, and the light lies in the other direction. So level 11 as it is designed is unlikely ever to show displacement in these agents. The test with two sides above avoids this, because there both places are equally far from the light.
- **Level 12.** There were 39 paid presses for each agent, more than a hundred times as many as in level 12, and no sign of an effect. On eight development worlds there had been one, of three presses a minute. It did not hold up. Why any tile works and one tile does not is open. One possible reason is that the part of the brain that chooses signals is not told which tile it stands on. Another is that 39 paid presses are still far fewer than the 500 to 700 where any tile paid. The two have not been told apart.

```
npm run brains -- --only distant,oneTile --from 1 --seeds 4
```

## How small can the brain be?

Levels 2 and 5 were repeated with different numbers of memory cells, on seeds 6001 to 6014. Values are in [docs/complexity.json](docs/complexity.json).

| Memory cells (active at once) | Association, difference | Discrimination, difference | Approach to an untrained light |
|---|---|---|---|
| 8 (2) | 0.266, supported | 0.095, not supported | 0.50 |
| 16 (2) | 0.223, supported | 0.084, not supported | 0.45 |
| 32 (2) | 0.291, supported | 0.137, supported | 0.43 |
| 64 (4) | 0.265, supported | 0.160, supported | 0.39 |
| 128 (8), the default | 0.270, supported | 0.128, supported | 0.33 |
| 256 (15) | 0.305, supported | 0.130, supported | 0.39 |

Eight cells are enough to learn that lights are good. Those agents approach the trained light and an untrained one equally often (0.50 each). Telling two lights apart reaches the minimum effect of 0.1 from 32 cells. The step between 16 and 32 depends on that threshold: at 8 and 16 cells a smaller difference is present with p below 0.05. More than 64 cells did not help. The sweep was run once with version 0.1.0 and again with the corrected engine, both times on these seeds, and the same rows were supported.

## The lesson in the terrarium

*Run a full lesson* teaches a light in a living population, where agents are born, die and find other food. It is harder than a bench experiment.

| | Learning on | Learning off |
|---|---|---|
| Worlds (seeds 4001 to 4024) | 24 | 24 |
| Supported association | **17** | **0** |
| Attraction, cause unknown | 7 | 0 |
| Not supported | 0 | 24 |
| Mean approach to the light, afterwards | 9.0% | 3.3% |
| In the copy without the light | 1.3% | 1.9% |
| Agents starved during the lesson | 78 | 84 |

Values are in [docs/lesson.json](docs/lesson.json).

**The first version failed.** It ran 5 tests, 14 pairings and 8 tests while fruit kept falling, and it was supported in 1 of 12 worlds. Agents were full, and stray fruit lay near the test places. Two things changed: food is now withheld during tests, and a permutation test against showings from before the teaching replaced a fixed margin of five points. That version was supported in 7 of 12 new worlds (seeds 3001 to 3012). The number of trials was then raised to 8, 18 and 8, which was supported in 10 of 12 development worlds. All of this was done with version 0.1.0, where the first run on seeds 4001 to 4024 gave 18, 5 and 1. The table shows the same worlds with the corrected engine.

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

The journal watches for ten kinds of event. Each has a written criterion, a minimum effect and a test, by permutation or a normal approximation, at a threshold near 0.001. Each must hold twice, at least 40 simulated seconds apart, and lists other explanations. Tests are repeated as data arrive, which makes false alarms more likely than a single p suggests, so read an entry as a reason to run a controlled experiment. Its button does that.

### How often is it wrong?

Whole terrariums were run for eight days with a scripted human who shows lights, brings food, puts up a wall and answers one tile. Values are in [docs/alarms.json](docs/alarms.json).

| World | What cannot be there | Worlds with a false finding |
|---|---|---|
| Nothing to find: no learning, and signals made at random | Anything about learning, signals or culture | 1 of 60 (0 to 9%) |
| No learning by watching | Social learning, tradition | 0 of 60 (0 to 6%) |
| Every press of one tile is answered with food, no learning | Reciprocal exchange | 2 of 40 (1 to 17%) |
| A full lesson, no learning | Learned association, social learning, tradition | 0 of 24 (0 to 14%) |

The ranges are 95% intervals. The seeds start at 13001, and at 10001 for the second row. The false findings in the first and third row are all reciprocal exchange, which makes it the least reliable of the kinds tested here.

**These are the corrected criteria. The first ones were worse**, for three reasons:

- **Tradition** was reported in 4 of 6 development worlds where nobody could learn by watching. The agents had eaten near a light themselves, by chance. Now only agents that never ate while a light was on are counted.
- **Repeated use of a signal** was reported from three or four uses where a third of one was expected. A normal approximation fails there. Now at least five must be expected by chance.
- **Reciprocal exchange** counted every press as independent, though one agent on a tile presses again and again. It also mistook agents that food had drawn to the tile for agents that had learned to press. Now each agent counts once, and agents must also press more for the time they stand there.

The last two were found in the first run of the first row, in 5 of 60 worlds (8%, interval 4 to 18%). The table shows new worlds.

A strict criterion can also miss things. Three measurements where agents can learn:

- Where a tile pays, the exchange is reported in 29 of 40 worlds.
- After the lesson offered in Rosetta, the association is reported in 15 of 24 worlds.
- With the scripted human of the first row and everything switched on, the journal reported repeated use of a signal in 13 of 20 worlds, a gathering in 10 and social learning in 9. It never reported a learned association, probably because a light that is paired with food only now and then teaches too little. Use the lesson instead. Whether the other findings are true is not known, because in these worlds all of them are possible.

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
