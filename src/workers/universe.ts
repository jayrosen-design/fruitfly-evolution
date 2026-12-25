import type { SignalSpec, HumanSignal } from '../simulation/communication/signals';
import type { SimConfig } from '../simulation/config';
import type { Fruit } from '../simulation/environment/fruit';
import type { Command } from '../simulation/world';
import type { LessonPlan } from '../simulation/experiments/lesson';
import type { FromWorker, Scene, Speed, Topic, ToWorker } from './protocol';

export interface Frame {
  agents: Float32Array;
  tick: number;
  time: number;
  light: number;
  /** When it arrived, on the page's clock. */
  at: number;
}

/**
 * The page's end of one simulation worker. Fast data (frames, fruit, lights) stays here for the renderer to read;
 * everything the interface shows goes to `listen`.
 */
export class Universe {
  private readonly worker: Worker;
  scene: Scene | null = null;
  previous: Frame | null = null;
  current: Frame | null = null;
  signals: HumanSignal[] = [];
  tiles = new Float32Array(9);
  fields: Float32Array | null = null;
  fruit: Fruit[] = [];
  eggs: { x: number; z: number }[] = [];
  /** Raised whenever `fruit` or `eggs` is replaced. */
  thingsVersion = 0;
  pulses: { x: number; z: number; signal: number; at: number }[] = [];
  private tickets = new Map<number, (r: { data: ArrayBuffer; day: number; population: number }) => void>();
  private ticket = 0;

  constructor(
    readonly id: string,
    start: Extract<ToWorker, { type: 'start' | 'load' }>,
    private readonly listen: (m: FromWorker) => void,
  ) {
    this.worker = new Worker(new URL('./simulation.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent<FromWorker>) => this.receive(e.data);
    this.worker.onerror = (e) => listen({ type: 'error', message: e.message });
    this.send(start);
  }

  private send(m: ToWorker, transfer: Transferable[] = []): void {
    this.worker.postMessage(m, transfer);
  }

  private receive(m: FromWorker): void {
    if (m.type === 'frame') {
      const old = this.previous;
      this.previous = this.current;
      this.current = { agents: m.agents, tick: m.tick, time: m.time, light: m.light, at: performance.now() };
      this.signals = m.signals;
      this.tiles = m.tiles as Float32Array<ArrayBuffer>;
      this.fields = m.fields ?? null;
      m.pulses.forEach((p) => this.pulses.push({ ...p, at: performance.now() }));
      if (this.pulses.length > 160) this.pulses.splice(0, this.pulses.length - 160);
      if (old) this.send({ type: 'recycle', buffer: old.agents.buffer as ArrayBuffer }, [old.agents.buffer]);
      return;
    }
    if (m.type === 'things') {
      this.fruit = m.fruit;
      this.eggs = m.eggs;
      this.thingsVersion++;
      return;
    }
    if (m.type === 'saved') {
      this.tickets.get(m.ticket)?.(m);
      this.tickets.delete(m.ticket);
      return;
    }
    if (m.type === 'scene') this.scene = m.scene;
    this.listen(m);
  }

  run(running: boolean, speed: Speed): void {
    this.send({ type: 'run', running, speed });
  }
  step(): void {
    this.send({ type: 'step' });
  }
  command(command: Command): void {
    this.send({ type: 'command', command });
  }
  lesson(plan: LessonPlan | null): void {
    this.send({ type: 'lesson', plan });
  }
  watch(ids: number[]): void {
    this.send({ type: 'watch', ids });
  }
  topics(topics: Topic[]): void {
    this.send({ type: 'topics', topics });
  }
  overlay(fields: boolean, value: SignalSpec | null): void {
    this.send({ type: 'overlay', fields, value });
  }
  annotate(key: string, change: { note?: string; meaning?: string }): void {
    this.send({ type: 'annotate', key, ...change });
  }
  save(): Promise<{ data: ArrayBuffer; day: number; population: number }> {
    return new Promise((resolve) => {
      this.tickets.set(++this.ticket, resolve);
      this.send({ type: 'save', ticket: this.ticket });
    });
  }
  close(): void {
    this.worker.terminate();
  }
}

export const newWorld = (cfg: SimConfig): ToWorker & { type: 'start' } => ({ type: 'start', cfg });
