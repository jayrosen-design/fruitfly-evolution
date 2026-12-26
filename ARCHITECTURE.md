# Architecture

## In one page

```
 page                                             worker, one per terrarium
 ─────────────────────────────                    ──────────────────────────────────
 React sections ── zustand store ── commands ──►  Laboratory
                        ▲                          ├─ World        the simulation
                        └── status, topics ◄────── ├─ Rosetta      dictionary, sham world
                                                   ├─ Society      groups, metrics
 three.js Stage ◄──── frames, 14 floats an agent ─ └─ Discoveries  tests, journal
        │
 IndexedDB: saves, replays, reports, notes        experiment workers: one per spare core
```

- **The engine is plain TypeScript** in [`src/simulation`](src/simulation). It imports nothing from React, three.js, the browser or a worker, and runs the same in Node.
- **The World knows nothing about its observers.** The dictionary, the metrics and the discovery tests read it and never write to it. A test checks that a watched world and an unwatched one stay identical.
- **The page never computes the simulation.** It sends commands and draws what comes back, so a slow frame does not slow the world and a fast world does not freeze the page.

## The simulation step

Time advances in fixed steps of 0.1 simulated seconds at every playback speed. Lengths are centimetres. One step:

1. Once a second: weather, fruit, hatching.
2. Chemicals spread on a coarse grid.
3. The spatial hash is rebuilt, so that neighbours are found without comparing every pair. An agent notices at most a dozen others, and they are the nearest ones.
4. Each agent senses, chooses what to attend to, moves and feeds. Once a second, on staggered steps, it also ages, consolidates memory and may signal.

Agents are columns of typed arrays (`Population`), not objects. This keeps the inner loop free of allocation and makes a save a copy of memory.

### Determinism

The same seed, settings and commands at the same steps give the same history on the same JavaScript engine. Behaviour and environment draw from separate random streams, so two branches that differ in behaviour still share their weather. Commands carry the step at which they were applied. Values that are refreshed only now and then, such as light, are stored in saves, because recomputing them at load made reloaded worlds drift.

Different browsers may round `Math.sin` and similar functions differently, so a history is not guaranteed to match across engines. This has not been measured.

## The brain

```
28 features of what is attended ─► 128 memory cells, 8 active ─► value, novelty
                                                                       │
26 inputs: smell, goal, hunger, light, walls, touch, neighbours ◄──────┘
        ├──────── inherited reflexes ───────┐
        └─► 12 recurrent units ─────────────┴─► turn, walk, fly, feed, rest, groom
```

- **Attention.** An agent attends to one thing at a time: a fruit, a light, a tile, another agent. Things compete by size, learned value, novelty and goal.
- **Memory.** Each memory cell samples five of the 28 features at random. Only the most excited 6% stay active. Cells seen recently stay eligible for some seconds. When food is tasted, each eligible connection moves toward the reward: `w += rate × eligibility × (reward − w)`. Short-term memory decays, and part of it becomes long-term memory, faster during rest. A signal that stops paying loses its value while the agent is hungry.
- **Watching.** Seeing another agent feed is a weaker reward. This is built in and can be switched off.
- **Signals.** About once a second an agent may release one of three chemicals, make one to four wing pulses, or press the tile it stands on. The chance depends on eight coarse contexts. Signals that precede food become more likely, and signals heard near food are copied. No signal has a meaning in the code.
- **Evolution.** Fifteen genes and the controller's weights pass to offspring with mutation. **Memories do not.** There is no fitness function. Agents that eat enough to breed leave offspring.

The rule for memory comes from Fruit Fly Lingo, with eligibility over time added. No gradient descent and no pretrained network is used.

Six variants of the brain are settings in [`config.ts`](src/simulation/config.ts), all off by default. `sharedError`, `jointAttention`, `conformist` and `crowd` change how agents learn from each other. The last remembers where a dozen neighbours were last seen feeding. `attentiveSignals` lets signals depend on what was looked at, and `placeCues` lets a light bring a place to mind. Turn one on with `--set` on the command line. Their memory is allocated when a world is created, so a running world cannot switch on `crowd`, `attentiveSignals` or `placeCues`. [EXPERIMENTS.md](EXPERIMENTS.md) says what each achieved.

## Measuring communication live

While you show a light, the worker runs an exact copy of the world in lockstep without it. Approach is counted in both, and the dictionary reports the difference. [EXPERIMENTS.md](EXPERIMENTS.md) lists the criteria for each status.

A copy of the world is also kept once a simulated minute, the last three at a time. When a finding is confirmed, the copy from before it and the commands since are stored, and *View replay* recomputes the event rather than playing a recording.

## Rendering

three.js is used directly, without a React layer, because everything in the scene is instanced and updated from one array each frame. Agents are drawn at two levels of detail. Frames are interpolated between simulation steps. Three quality settings change plant density, shadows, resolution and post-processing, and resolution falls further when frames are slow.

It uses WebGL2. WebGPU is **not** implemented. The custom materials would have to be rewritten in three.js's shading language, and there was no GPU here to check the result. See [ROADMAP.md](ROADMAP.md).

## Speed

Engine only, one thread of an Intel Xeon, Node 22, floor and fruit scaled with the population. Reproduce with `npm run bench`.

| Agents | Milliseconds a step | Times real time |
|---|---|---|
| 160 | 0.65 | 154 |
| 500 | 2.15 | 48 |
| 1,000 | 4.97 | 20 |
| 2,000 | 11.6 | 8.6 |
| 5,000 | 39.1 | 2.5 |
| 10,000 | 109 | 0.9 |

**These are engine figures.** Frames per second on a real graphics card have not been measured: development used software rendering at 1 to 20 frames a second. No phone has been used either, only an emulated one. The app starts with 160 agents and leaves room for 600. *New terrarium* offers up to 2,000 founders and room for 10,000. Floor and food grow with the number of founders, from 40 by 26 cm for up to 160 to 142 by 92 cm for 2,000, so a large population is no more crowded than a small one. The floor does not grow afterwards, when the population does.

## Storage and offline use

Worlds are saved in IndexedDB every minute while the page is visible, and when it is hidden. If the browser refuses storage, the app keeps them in memory. A save is a versioned binary file that can be exported and imported. A service worker stores the built files, so the app opens without a network.

**Nothing runs while the app is closed.** On return, the app can compute the time you were away, up to two simulated days (eight minutes), by running the simulation quickly.

## Folders

| Folder | Contents |
|---|---|
| `src/simulation` | The engine, observers, statistics and experiments |
| `src/workers` | The worker, its protocol, and the page's end of it |
| `src/rendering` | Scene, agents, plants, cameras, fly vision |
| `src/features` | The seven sections and the neural view |
| `src/store`, `src/persistence` | Application state and IndexedDB |
| `src/audio` | Sound made with Web Audio, no samples |
| `tests` | Engine, determinism, statistics, acceptance criteria |
| `scripts` | Command-line runs, benchmark, browser checks |
| `docs` | Recorded results, sources, pictures |
