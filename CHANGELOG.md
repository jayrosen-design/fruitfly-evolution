# Changelog

## 0.3.0, 26 December 2026

The next three items of the roadmap. The standard brain is unchanged, so earlier results still hold.

Added:

- `crowd`, a sixth variant of the brain, off by default. An agent remembers where a dozen neighbours were last seen feeding and follows the majority
- Transmission chains with this learner (`npm run crowd`). A preference lasts four generations and, weaker, ten. Level 8 itself still fails
- Levels 11 and 12 with better teaching (`npm run brains -- --only distant,oneTile`). Both still fail, and it is known why for level 11
- A repetition of the test of `placeCues` and `attentiveSignals` on 28 new worlds. Both held

## 0.2.0, 25 December 2026

The first items of the roadmap. All results were measured again, and every verdict of the twelve levels stayed the same.

Changed:

- **Agents notice the nearest dozen neighbours.** Before, they noticed the first dozen found, so a crowd could hide everybody on one side of it. The same seed therefore gives another history than in 0.1.0. Saved worlds still open and go on with the new rule
- Three criteria of the journal are stricter, because they reported things that could not be there. A tradition now needs agents that never ate while a light was on. Repeated use of a signal needs enough cases. An exchange at a tile counts each agent once and needs agents to press more for the time they stand there
- Floor and food of a new terrarium grow with the number of founders

Added:

- Why a preference does not survive: transmission chains with one thing changed at a time (`npm run chain`)
- Whether agents tell two people apart (`npm run people`)
- How often the journal is wrong (`npm run alarms`)
- Five variants of the brain, all off by default, and a test of two of them (`npm run brains`)
- A repetition of level 9 on 28 new worlds, because it no longer passed the correction for twelve tests

## 0.1.0, 25 December 2026

First version.

- Headless, deterministic engine: senses, sparse associative memory, inherited controller, signalling, breeding, fruit, weather, walls
- Twelve experiments with controls and held-out results, eight supported and four not
- Rosetta: composed lights and pulses, a platform of nine tiles, a full lesson against a sham world, a dictionary with stated criteria
- Journal of findings with replay, investigation and control experiment
- Terrarium in WebGL2 with six cameras, day, night, rain and sound
- Parallel worlds, saves, export and import, CSV and JSON
- Desktop and phone layouts, installable, works offline

Fixed before release:

- Reloaded worlds drifted from the original, because light, metabolism and the ground were recomputed at load
- The first lesson design was supported in 1 of 12 worlds. It was redesigned and tested again on fresh seeds
- Sliders had no accessible name
- The app did not open offline when its server had sent a `Vary` header
