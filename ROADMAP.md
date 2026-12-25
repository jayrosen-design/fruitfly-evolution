# Roadmap

Ordered by how much each would teach us, not by effort. Nothing here is promised.

## Answered in version 0.2.0

Details are in [EXPERIMENTS.md](EXPERIMENTS.md).

- **Why does transmission fail?** The preference is lost at the first handover. Demonstrators stop showing it, watching teaches how good a light is and not how many chose it, and credit is smeared. More demonstrations, stronger learning and overlapping generations did not help, and neither did four remedies.
- **Do agents tell people apart?** By the look and rhythm of their lights, yes. By place, by time of day or as a person, no.
- **How often is the journal wrong?** In 1 of 60 worlds with nothing to find. Three criteria were corrected on the way.
- **A floor that grows with the population.** Done for new terrariums.
- **Signals that depend on what is seen, and lights that stand for a place.** Both exist as switches and pass a fair test. Levels 11 and 12 still fail with them.

## Next

1. **A learner that amplifies the majority.** Copying what most others do was tried once and failed, probably because an observer seldom has eaters at both lights in view. Remembering which light each neighbour was last seen at would remove that limit. The test is level 8, unchanged, on new seeds.
2. **Teach level 11 so that agents find the hidden food.** The light keeps them at the wrong end of the arena, so few ever learn where the food is. Then run it with `placeCues`.
3. **More paid presses in level 12.** There is about one for every three agents. Then run it with `attentiveSignals`.
4. **Real hardware.** Frame rate on a graphics card and on phones. This needs somebody with the devices.

## Performance

- **WebGPU.** The renderer uses WebGL2. Moving means rewriting the custom materials in three.js's shading language. Worth doing if drawing, not simulating, turns out to be the limit.
- **Rust and WebAssembly.** The engine is typed arrays and loops, which port well. At present 10,000 agents run at nine tenths of real time on one thread, so this waits for a need.

## A world that keeps running

The app does not run while closed. A headless server would, and the parts exist:

- `Laboratory` runs in Node and holds the world, the dictionary and the journal.
- Saves are the same file on both sides, and commands carry the step at which they apply.
- It would step the world, append commands and snapshots to disk, and send the same frames the worker sends, over a WebSocket.
- It would need accounts or a shared secret, limits on commands per person, and a decision about who may change a shared world.

It should stay optional. The app must keep working alone and offline.
