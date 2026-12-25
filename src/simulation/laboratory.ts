import { DiscoveryEngine, type Discovery, type DiscoveryData } from './analytics/discovery';
import { Rosetta, type RosettaData } from './analytics/rosetta';
import { Society, type SocietyData } from './analytics/society';
import { loadWorld, saveWorld } from './persistence/serialize';
import type { Command, World } from './world';

interface Notes {
  rosetta: RosettaData;
  society: SocietyData;
  discoveries: DiscoveryData;
}

/** A world with its observers attached. This is what the application runs and saves. */
export class Laboratory {
  readonly rosetta: Rosetta;
  readonly society: Society;
  readonly discoveries: DiscoveryEngine;
  /** Snapshots taken once a simulated minute, newest last, so that a discovery can be replayed. */
  readonly recent: { tick: number; data: ArrayBuffer }[] = [];

  constructor(
    readonly world: World,
    notes?: Notes,
    onDiscovery: (d: Discovery) => void = () => {},
  ) {
    this.rosetta = new Rosetta(world);
    this.society = new Society(world);
    this.discoveries = new DiscoveryEngine(world, this.rosetta, this.society, onDiscovery);
    if (notes) {
      this.rosetta.data = notes.rosetta;
      this.society.restore(notes.society);
      this.discoveries.data = notes.discoveries;
    }
    world.on((e) => {
      this.rosetta.onEvent(e);
      this.society.onEvent(e);
      this.discoveries.onEvent(e);
    });
  }

  apply(c: Command): void {
    if (c.do === 'signal') this.rosetta.beforeSignal();
    this.world.apply(c);
  }

  step(): void {
    this.world.step();
    this.rosetta.step();
    this.society.step();
    this.discoveries.step();
    if (this.world.tick % 600 === 0) {
      this.recent.push({ tick: this.world.tick, data: saveWorld(this.world) });
      if (this.recent.length > 3) this.recent.shift();
    }
  }

  run(ticks: number): void {
    for (let n = 0; n < ticks; n++) this.step();
  }

  save(): ArrayBuffer {
    const notes: Notes = {
      rosetta: this.rosetta.data,
      society: this.society.save(),
      discoveries: this.discoveries.data,
    };
    return saveWorld(this.world, notes);
  }

  static load(data: ArrayBuffer, onDiscovery?: (d: Discovery) => void): Laboratory {
    const { world, extra } = loadWorld(data);
    return new Laboratory(world, extra as Notes | undefined, onDiscovery);
  }
}
