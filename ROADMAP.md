# Roadmap

Ordered by how much each would teach us, not by effort. Nothing here is promised.

## Answered in version 0.2.0

Details are in [EXPERIMENTS.md](EXPERIMENTS.md).

- **Why does transmission fail?** The preference is lost at the first handover. Demonstrators stop showing it, watching teaches how good a light is and not how many chose it, and credit is smeared. More demonstrations, stronger learning and overlapping generations did not help, and neither did four remedies.
- **Do agents tell people apart?** By the look and rhythm of their lights, yes. By place, by time of day or as a person, no.
- **How often is the journal wrong?** In 1 of 60 worlds with nothing to find. Three criteria were corrected on the way.
- **A floor that grows with the population.** Done for new terrariums.
- **Signals that depend on what is seen, and lights that stand for a place.** Both exist as switches and pass a fair test, twice. Levels 11 and 12 still fail with them.

## Answered in version 0.3.0

- **Does following the majority keep a tradition alive?** Yes, for ten generations and fading, if observers watch in small groups. The rule is built in. In level 8, where observers mostly notice each other and few demonstrators, it does not help.
- **Does level 11 work when agents find the hidden food?** No. The light becomes attractive itself and draws agents away from the food it announces.
- **Does level 12 work with more paid presses?** No, not with a hundred times as many.

## Next

1. **A tradition in the living terrarium.** So far the experimenter arranges the generations. Switch `crowd` on in a world with births and deaths, teach one light and stop. The test is whether agents born long after prefer it, against a world where nobody can watch.
2. **Does following the majority evolve?** Make the rule an inherited number that starts at none, and see whether selection raises it. That would show where it comes from. At present it is written in.
3. **A level 11 without a magnet.** The signal should come from no particular place, such as a change of the light in the whole room or a vibration, so that approaching it does not lead away from the food.
4. **Which tile am I on?** The part of the brain that chooses signals is not told, which may be why one paying tile fails where any tile works. The other suspect is that one tile still pays more than ten times less often. Test the second first, with longer sessions, because it needs no new brain.
5. **Real hardware.** Frame rate on a graphics card and on phones. This needs somebody with the devices.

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
