# Changelog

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
