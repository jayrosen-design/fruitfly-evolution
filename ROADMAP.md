# Roadmap

Ordered by how much each would teach us, not by effort. Nothing here is promised.

## Next

1. **Why does transmission fail?** Vary the strength of learning by watching, the number of demonstrations and overlap between generations. Level 8 is the most informative failure.
2. **Do agents tell people apart?** Two scripted humans with different signals, places or timing, and one of them reliable. The interface has no notion of users yet.
3. **False alarm rate of the journal.** Many worlds with learning off, counting every finding.
4. **Real hardware.** Frame rate on a graphics card and on phones. Then a floor that grows with the population, so that thousands of agents are not crowded.

## Different brains

- Let the signal policy see what is attended, which level 12 needs.
- Link a signal to a remembered place, which level 11 needs.
- Both should be switches, so that the present results stay reproducible.

## Performance

- **WebGPU.** The renderer uses WebGL2. Moving means rewriting the custom materials in three.js's shading language. Worth doing if drawing, not simulating, turns out to be the limit.
- **Rust and WebAssembly.** The engine is typed arrays and loops, which port well. At present 10,000 agents run at real time on one thread, so this waits for a need.

## A world that keeps running

The app does not run while closed. A headless server would, and the parts exist:

- `Laboratory` runs in Node and holds the world, the dictionary and the journal.
- Saves are the same file on both sides, and commands carry the step at which they apply.
- It would step the world, append commands and snapshots to disk, and send the same frames the worker sends, over a WebSocket.
- It would need accounts or a shared secret, limits on commands per person, and a decision about who may change a shared world.

It should stay optional. The app must keep working alone and offline.
