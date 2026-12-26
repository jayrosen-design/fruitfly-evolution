# Working on this repository

For people and for coding assistants.

## Attribution

The author is **jayrosen-design**. Commit only as `jayrosen-design <16291219+jayrosen-design@users.noreply.github.com>`. Do not add co-author trailers, tool signatures, session links or the name of any assistant or model to commits, code, documents, issues or pull requests.

## Data

All data in this repository are synthetic, produced by the simulation here, and open. Do not add data about real people.

## Rules

- `src/simulation` imports nothing outside itself. A test enforces it.
- Randomness comes from `Rng` only. `Math.random` and clocks do not belong in the engine.
- Observers read the world and never write to it.
- Anything refreshed only now and then goes into the save, or reloaded worlds drift.
- No scripted meaning, no scripted discoveries. If a mechanism is built in, say so in the experiment's cautions.
- Lengths are centimetres, times are simulated seconds.
- The interface says "agents" and never says that they understand or speak.

## Experiments

- Develop on seeds 1 to 30, and do not trust an effect seen on eight of them. Report on seeds that have not been used, and say which. Used so far: 1000 to 1013, 3001 to 3012, 4001 to 4024, 6001 to 6014, 8001 to 8014, 9001 to 9014, 9101 to 9114, 10001 to 10060, 11001 to 11014, 12001 to 12028, 13001 to 13060, 14001 to 14028, 15001 to 15028, 16001 to 16028.
- Write `minEffect` before looking at results.
- Report failures in [EXPERIMENTS.md](EXPERIMENTS.md) as plainly as successes.
- A change to the engine that alters behaviour makes the results in `docs/*.json` out of date. Rerun them, or say that they are out of date.

## Before a commit

```
npm run typecheck
npm test
npm run build && npm run e2e    # needs Playwright and Chromium
```

Style is Prettier with single quotes and 110 columns, and Airbnb conventions. Comments explain why, not what.
