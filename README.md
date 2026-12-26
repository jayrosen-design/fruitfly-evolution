# Drosophila

A glass terrarium of small learning agents, in the browser, and a laboratory for one question: can a population that starts out knowing nothing come to share signals with itself, and with you?

![The terrarium in daylight, with agents feeding on fruit around a platform of nine tiles](docs/images/terrarium.jpg)

The agents smell, see, taste, eat, sleep, breed, learn and signal by themselves. You cannot steer them. You can feed them, change their world, project lights and vibrations, and answer them. Nothing about you or your signals is built into them, and nothing in the program announces a discovery on a timer. Every finding is a statistical test on what the agents did.

**What has been measured so far.** In 14 fresh worlds, agents learned that a neutral light goes with food, kept it for a day, recognised it in a new place, told it from another light and picked it up by watching others. They pressed a tile more when a scripted human answered. A learned preference did **not** survive four generations, agents did **not** combine two learned signals, act on a signal about something out of sight, or keep up a two-way exchange. That is 8 of 12 levels supported and 4 not. Later studies show [why the preference is lost](EXPERIMENTS.md#why-a-preference-does-not-survive), that it [lasts longer when agents follow the majority](EXPERIMENTS.md#a-learner-that-follows-the-majority), a rule that is built in and off by default, and that agents [know lights, not people](EXPERIMENTS.md#can-they-tell-two-people-apart).

The agents are inspired by fruit flies. They are not a model of one, and nothing here has been validated against real animals.

## Run it

Node 22 or later.

```
npm install
npm run dev        # http://localhost:5173
npm run build      # a static site in dist/, which can be served from any folder
npm run preview    # serve that build
```

There is no account, server, API key or language model. After the first visit the built version also opens without a network, and it can be installed as an app. Terrariums are stored in the browser on your device.

## A first session

1. Open **Rosetta** and choose *Run a full lesson*, then set the speed to Max. The light is tested, paired with food 18 times and tested again, each time against an identical copy of the world in which it was never shown. Food is withheld during the tests, as in a laboratory, so some agents starve.
2. Read the entry for the blue triangle. In our own check, 17 of 24 lessons ended as *Supported association* and the others as *cause unknown*. With learning switched off none succeeded.
3. When a discovery card appears, choose *View replay*, *Investigate* or *Run control experiment*.
4. In **Terrarium**, copy the world, take one thing away, such as agent signals, and watch both side by side.

![The Rosetta panel after a lesson, with the measured response, the response in the copy without the signal, and a discovery card](docs/images/rosetta.jpg)

| Section | What it is for |
|---|---|
| Terrarium | Food, weather, parallel worlds, saves, picture and sound |
| Individuals | One agent: its family, its history, what it values, and two brains side by side |
| Civilization | Where they go, who meets whom, walls, and how two sides differ |
| Rosetta | Signals you compose, the platform, and the dictionary |
| Experiments | Twelve levels, each with a control, run on your device |
| Research Journal | Findings, their evidence and other explanations, and your notes |
| Observatory | Population, signals, learning and speed over time, as CSV or JSON |

Keys: `Space` run or pause, `N` one step, `[` `]` slower or faster, `1` to `7` sections, `C` next camera, `H` hide everything, `?` the full list.

![A close view of an agent beside its live controller activity](docs/images/neural.jpg)

## Without the browser

The engine does not know that a screen exists.

```
npm run world -- 12 1              # twelve days of seed 1, one line a day
npm run experiments -- --seeds 14  # the twelve levels
npm run lesson -- 4001 6 on        # full lessons in six terrariums, learning on
npm run chain                      # why a preference is lost between generations
npm run crowd                      # whether following the majority keeps it
npm run people                     # whether agents tell two people apart
npm run brains                     # two changes to the brain
npm run alarms                     # how often the journal is wrong; slow
npm run bench                      # speed by number of agents
npm test                           # 49 tests, about two minutes
npm run e2e                        # the built app on a desktop and a phone; needs Playwright
```

## Documents

- [EXPERIMENTS.md](EXPERIMENTS.md): designs, results, failures and how to add an experiment
- [ARCHITECTURE.md](ARCHITECTURE.md): how it is built, and speed
- [RESEARCH.md](RESEARCH.md): what is borrowed from biology, what is invented, and [sources](docs/bibliography.md)
- [PROGRESS.md](PROGRESS.md): what works, what was checked and what was not
- [ROADMAP.md](ROADMAP.md), [CHANGELOG.md](CHANGELOG.md), [AGENTS.md](AGENTS.md)

Made by [jayrosen-design](https://github.com/jayrosen-design). The memory rule and the anatomy of the fly grew out of an earlier project, [Fruit Fly Lingo](https://github.com/jayrosen-design/fly-lingo).
