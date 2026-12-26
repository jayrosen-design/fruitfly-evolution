# Progress

As of 26 December 2026.

## The twelve acceptance criteria

| | Criterion | State | Checked by |
|---|---|---|---|
| 1 | Agents live without control | Works | `tests/acceptance.test.ts` |
| 2 | They differ through experience | Works | same |
| 3 | They learn an association with a light | Works | same, and level 2 |
| 4 | Learning is told apart from chance | Works | same, and levels 2 to 6 |
| 5 | Memory survives saving | Works | same, and in the browser |
| 6 | Agents' signals are recorded | Works | same |
| 7 | The dictionary shows evidence | Works | same |
| 8 | It runs without a screen | Works | same |
| 9 | One world becomes two | Works | same, and in the browser |
| 10 | Desktop and phone | Works in emulation | `scripts/e2e.mjs`. No real phone was used |
| 11 | No outside service | Works | same, and requests watched in the browser |
| 12 | No invented findings | Mostly holds. 1 false finding in 60 worlds with nothing to find | same, and `npm run alarms` |

## The phases

| Phase | State |
|---|---|
| 1 Engine, agents, terrarium | Done |
| 2 Learning and memory | Done |
| 3 Human signals and dictionary | Done |
| 4 Agent signals and social learning | Built. Social learning is supported. Useful signalling between agents has not been shown |
| 5 Culture and generations | Built and tested. **Level 8 is not supported**. A preference lasts ten generations, fading, with a built-in majority rule and small groups of observers |
| 6 Research platform | Experiments, statistics, export, replay and command line done. No server |

## Not done

- WebGPU, Rust and WebAssembly
- A server that keeps a world running
- Traditions in the living terrarium. So far they last only in chains that the experimenter arranges
- An interface for several human users

## Not checked

- Frame rate on a graphics card
- Real phones and tablets, and browsers other than Chromium
- Sound, by ear
- Whether a history matches between different JavaScript engines
- Screen readers. Names and roles were checked, not a full session

There is no licence yet, so others have no stated right to reuse the code. That is the owner's decision.
