import type { SimConfig } from '../config';
import { genomeSize } from '../evolution/genome';
import { World, type Slow } from '../world';

/** Raise this when a saved field changes meaning, and add a step to `migrate`. */
export const SAVE_VERSION = 1;
const MAGIC = 0x534f5244; // "DROS"

interface Header {
  version: number;
  cfg: SimConfig;
  tick: number;
  rng: number[];
  envRng: number[];
  nextId: number;
  nextEntity: number;
  rows: number;
  fruit: World['fruit'];
  signals: World['signals'];
  eggs: Omit<World['eggs'][number], 'genome'>[];
  tileLit: number[];
  disturbances: World['disturbances'];
  totals: World['totals'];
  commandLog: World['commandLog'];
  slow: Slow;
  columns: [string, 'f32' | 'i32' | 'u8', number][];
  /** Anything the caller wants to travel with the world, such as its journal. */
  extra?: unknown;
}

const kindOf = (c: ArrayBufferView) =>
  c instanceof Float32Array ? 'f32' : c instanceof Int32Array ? 'i32' : 'u8';
const pad = (n: number) => (n + 3) & ~3;

/** One self-describing binary block: header JSON, then every agent column, field and egg genome. */
export function saveWorld(w: World, extra?: unknown): ArrayBuffer {
  const p = w.pop;
  const rows = p.count ? p.rows[p.count - 1] + 1 : 0;
  const parts: [string, 'f32' | 'i32' | 'u8', ArrayBufferView & { length: number }][] = Object.entries(
    p.columns,
  ).map(([name, c]) => [name, kindOf(c), c.subarray(0, (c.length / p.cap) * rows)]);
  parts.push(['fields', 'f32', w.fields.data]);
  const n = genomeSize(p.H);
  const genomes = new Float32Array(w.eggs.length * n);
  w.eggs.forEach((e, k) => genomes.set(e.genome, k * n));
  parts.push(['eggs', 'f32', genomes]);

  const header: Header = {
    version: SAVE_VERSION,
    cfg: w.cfg,
    tick: w.tick,
    rng: w.rng.state,
    envRng: w.envRng.state,
    nextId: p.nextId,
    nextEntity: w.nextEntity,
    rows,
    fruit: w.fruit,
    signals: w.signals,
    eggs: w.eggs.map(({ genome: _, ...e }) => e),
    tileLit: [...w.tileLit],
    disturbances: w.disturbances,
    totals: w.totals,
    commandLog: w.commandLog,
    slow: w.slow,
    columns: parts.map(([name, kind, c]) => [name, kind, c.length]),
    extra,
  };
  const json = new TextEncoder().encode(JSON.stringify(header));
  const size = 8 + pad(json.length) + parts.reduce((s, [, , c]) => s + pad(c.byteLength), 0);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, json.length, true);
  out.set(json, 8);
  let o = 8 + pad(json.length);
  parts.forEach(([, , c]) => {
    out.set(new Uint8Array(c.buffer, c.byteOffset, c.byteLength), o);
    o += pad(c.byteLength);
  });
  return out.buffer;
}

export function readHeader(data: ArrayBuffer): Header {
  const view = new DataView(data);
  if (data.byteLength < 8 || view.getUint32(0, true) !== MAGIC)
    throw new Error('This file is not a Drosophila save.');
  const header = JSON.parse(
    new TextDecoder().decode(new Uint8Array(data, 8, view.getUint32(4, true))),
  ) as Header;
  if (header.version > SAVE_VERSION)
    throw new Error(`This save needs a newer version of the application (save format ${header.version}).`);
  return header;
}

export function loadWorld(data: ArrayBuffer): { world: World; extra: unknown } {
  const h = readHeader(data);
  const w = new World(h.cfg, false);
  const p = w.pop;
  let o = 8 + pad(new DataView(data).getUint32(4, true));
  let genomes = new Float32Array(0);
  h.columns.forEach(([name, kind, length]) => {
    const c =
      kind === 'f32'
        ? new Float32Array(data, o, length)
        : kind === 'i32'
          ? new Int32Array(data, o, length)
          : new Uint8Array(data, o, length);
    o += pad(c.byteLength);
    if (name === 'fields') w.fields.data.set(c);
    else if (name === 'eggs') genomes = c as Float32Array<ArrayBuffer>;
    else p.columns[name]?.set(c);
  });
  p.nextId = h.nextId;
  p.reindex();
  w.rng.state = h.rng;
  w.envRng.state = h.envRng;
  w.nextEntity = h.nextEntity;
  w.fruit = h.fruit;
  w.signals = h.signals;
  const n = genomeSize(p.H);
  w.eggs = h.eggs.map((e, k) => ({ ...e, genome: genomes.slice(k * n, k * n + n) }));
  w.tileLit.set(h.tileLit);
  w.disturbances = h.disturbances;
  Object.assign(w.totals, h.totals);
  w.commandLog = h.commandLog;
  w.tick = h.tick;
  w.resume(h.slow);
  return { world: w, extra: h.extra };
}

/** An independent copy that will continue exactly as the original would. */
export const cloneWorld = (w: World): World => loadWorld(saveWorld(w)).world;
