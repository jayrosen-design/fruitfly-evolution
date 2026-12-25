import { create } from 'zustand';
import type { Discovery } from '../simulation/analytics/discovery';
import { BLUE_TRIANGLE, type SignalSpec } from '../simulation/communication/signals';
import { DEFAULT_CONFIG, type SimConfig } from '../simulation/config';
import type { FruitKind } from '../simulation/environment/fruit';
import { readHeader } from '../simulation/persistence/serialize';
import type { Command } from '../simulation/world';
import * as db from '../persistence/db';
import type { CameraMode } from '../rendering/camera';
import type { Quality } from '../rendering/stage';
import type { FieldView } from '../rendering/things';
import type { Detail, FromWorker, Speed, Status, Topic } from '../workers/protocol';
import { newWorld, Universe } from '../workers/universe';

export type Section =
  'terrarium' | 'individuals' | 'civilization' | 'rosetta' | 'experiments' | 'journal' | 'observatory';
export type TopicData = { [T in Topic]?: Extract<FromWorker, { type: 'topic'; topic: T }> };
export type Tool =
  | { kind: 'look' }
  | { kind: 'fruit'; fruit: FruitKind }
  | { kind: 'signal' }
  | { kind: 'pulse'; pulses: number }
  | { kind: 'pair' };

export interface World {
  id: string;
  name: string;
  parent?: string;
  change?: string;
  status: Status | null;
  /** Raised when the terrarium itself is known and can be drawn. */
  ready: boolean;
  journal: Discovery[];
  replay?: { title: string; of: string };
  topics: TopicData;
  /** Real seconds this world has been open, for display beside simulated time. */
  opened: number;
}

export interface Settings {
  quality: Quality | 'auto';
  saver: boolean;
  reduced: boolean;
  catchUp: boolean;
  dock: 'left' | 'right';
  muted: boolean;
  volumes: { master: number; wings: number; habitat: number; signals: number; neural: number };
}

const DEFAULTS: Settings = {
  quality: 'auto',
  saver: false,
  reduced: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  catchUp: true,
  dock: 'right',
  muted: true,
  volumes: { master: 0.7, wings: 0.6, habitat: 0.5, signals: 0.6, neural: 0.4 },
};

const recall = <T>(key: string, fallback: T): T => {
  try {
    return { ...fallback, ...(JSON.parse(localStorage.getItem(key) ?? '{}') as T) };
  } catch {
    return fallback;
  }
};
const remember = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is refused in some private windows; the setting then lasts for this visit.
  }
};

/** Live simulations, kept out of the store because they are not plain data. */
export const universes = new Map<string, Universe>();

interface State {
  worlds: World[];
  active: string;
  /** World shown beside the active one. */
  beside: string | null;
  section: Section | null;
  hidden: boolean;
  running: boolean;
  speed: Speed;
  camera: CameraMode;
  selected: number;
  compared: number;
  details: Map<number, Detail>;
  tool: Tool;
  spec: SignalSpec;
  fields: FieldView;
  knowledge: string | null;
  sides: boolean;
  links: 'none' | 'contacts' | 'messages';
  settings: Settings;
  stats: { fps: number; quality: Quality; scale: number };
  toast: { world: string; discovery: Discovery } | null;
  notice: string | null;
  progress: { done: number; total: number } | null;
  saves: db.SaveInfo[];
  /** Experiment to open, set when a journal entry asks for its control. */
  wanted: string | null;
  booted: boolean;
}

export const useApp = create<State>(() => ({
  worlds: [],
  active: '',
  beside: null,
  section: null,
  hidden: false,
  running: true,
  speed: 1,
  camera: 'terrarium',
  selected: 0,
  compared: 0,
  details: new Map(),
  tool: { kind: 'look' },
  spec: BLUE_TRIANGLE,
  fields: 'none',
  knowledge: null,
  sides: false,
  links: 'none',
  settings: recall('drosophila.settings', DEFAULTS),
  stats: { fps: 0, quality: 'high', scale: 1 },
  toast: null,
  notice: null,
  progress: null,
  saves: [],
  wanted: null,
  booted: false,
}));

const { getState: get, setState: set } = useApp;
export const activeWorld = (s: State) => s.worlds.find((w) => w.id === s.active);
const uid = () => Math.random().toString(36).slice(2, 10);
const patch = (id: string, change: Partial<World> | ((w: World) => Partial<World>)) =>
  set((s) => ({
    worlds: s.worlds.map((w) =>
      w.id === id ? { ...w, ...(typeof change === 'function' ? change(w) : change) } : w,
    ),
  }));

export const notify = (notice: string) => {
  set({ notice });
  setTimeout(() => get().notice === notice && set({ notice: null }), 5200);
};

// ---------- worlds ----------

function receive(id: string, m: FromWorker): void {
  switch (m.type) {
    case 'scene':
      patch(id, { ready: true });
      pace();
      attend();
      break;
    case 'status':
      patch(id, { status: m.status });
      if (
        m.status.replay &&
        !m.status.running &&
        m.status.tick >= m.status.replay.until &&
        id === get().active &&
        get().running
      )
        set({ running: false });
      break;
    case 'journal':
      patch(id, { journal: m.discoveries });
      break;
    case 'topic':
      patch(id, (w) => ({ topics: { ...w.topics, [m.topic]: m } }));
      break;
    case 'details':
      if (id === get().active) set({ details: new Map(m.details.map((d) => [d.id, d])) });
      break;
    case 'progress':
      set({ progress: m.done < m.total ? { done: m.done, total: m.total } : null });
      break;
    case 'discovery':
      patch(id, (w) => ({ journal: [...w.journal, m.discovery] }));
      set({ toast: { world: id, discovery: m.discovery } });
      if (m.replay)
        void db.put('replays', { key: db.replayKey(id, m.discovery), ...m.replay }).catch(() => {});
      break;
    case 'error':
      notify(m.message);
      break;
    default:
  }
}

function add(
  w: Pick<World, 'id' | 'name'> & Partial<World>,
  start: ConstructorParameters<typeof Universe>[1],
): void {
  set((s) => ({
    worlds: [...s.worlds, { status: null, ready: false, journal: [], topics: {}, opened: Date.now(), ...w }],
  }));
  universes.set(w.id, new Universe(w.id, start, (m) => receive(w.id, m)));
}

/** Tell every open world how fast to run. A replay runs alone. */
function pace(): void {
  const { running, speed, worlds, active } = get();
  const replaying = !!worlds.find((w) => w.id === active)?.replay;
  worlds.forEach((w) =>
    universes.get(w.id)?.run(running && (replaying ? w.id === active : !w.replay), speed),
  );
}

/** Ask the active world for what is on screen, and the others for only what comparisons need. */
function attend(): void {
  const { section, active, beside, selected, compared, links, fields, knowledge, camera, worlds } = get();
  const topics = new Set<Topic>();
  if (section === 'individuals') topics.add('individuals');
  if (section === 'civilization' || links !== 'none' || fields === 'occupancy' || camera === 'civilization')
    topics.add('society');
  if (section === 'rosetta' || section === 'journal' || knowledge) topics.add('rosetta');
  if (section === 'observatory' || section === 'journal') topics.add('history');
  const entry = worlds
    .find((w) => w.id === active)
    ?.topics.rosetta?.data.human.find((h) => h.key === knowledge);
  universes.forEach((u, id) => {
    const main = id === active;
    u.topics(main ? [...topics] : section === 'observatory' ? ['history', 'rosetta'] : []);
    u.watch(main ? [selected, compared].filter(Boolean) : []);
    u.overlay((main || id === beside) && fields === 'chemistry', main && entry ? entry.spec : null);
  });
}

export const run = {
  toggle: () => {
    set((s) => ({ running: !s.running }));
    pace();
  },
  speed: (speed: Speed) => {
    set({ speed, running: true });
    pace();
  },
  step: () => {
    set({ running: false });
    pace();
    universes.get(get().active)?.step();
  },
};

export const view = {
  section: (section: Section | null) => {
    set({ section });
    attend();
  },
  camera: (camera: CameraMode) => {
    const { selected } = get();
    if ((camera === 'macro' || camera === 'fly' || camera === 'neural') && !selected) selectSomeone();
    set({ camera });
    if (camera === 'fly') set({ fields: 'chemistry' });
    else if (camera === 'civilization') set({ fields: 'occupancy', links: 'contacts' });
    else
      set((s) => ({
        fields: s.section === 'civilization' ? s.fields : 'none',
        links: s.section === 'civilization' ? s.links : 'none',
      }));
    attend();
  },
  select: (id: number) => {
    set((s) => ({
      selected: id,
      compared: s.compared === id ? 0 : s.compared,
      camera: id || !['macro', 'fly', 'neural'].includes(s.camera) ? s.camera : 'terrarium',
    }));
    attend();
  },
  compare: (id: number) => {
    set({ compared: id });
    attend();
  },
  overlay: (change: Partial<Pick<State, 'fields' | 'links' | 'knowledge' | 'sides'>>) => {
    set(change);
    attend();
  },
  activate: (id: string) => {
    set((s) => ({
      active: id,
      beside: s.beside === id ? null : s.beside,
      selected: 0,
      compared: 0,
      details: new Map(),
      camera: ['macro', 'fly', 'neural'].includes(s.camera) ? 'terrarium' : s.camera,
    }));
    pace();
    attend();
  },
  beside: (id: string | null) => {
    set({ beside: id });
    attend();
  },
  settings: (change: Partial<Settings>) => {
    const settings = { ...get().settings, ...change };
    set({ settings });
    remember('drosophila.settings', settings);
  },
};

function selectSomeone(): void {
  const u = universes.get(get().active);
  const a = u?.current?.agents;
  if (!a) return;
  const stride = a.length / u.scene!.cfg.maxAgents;
  // Prefer an agent that is doing something on the ground.
  const ids: number[] = [];
  for (let o = 0; o < a.length; o += stride) if (a[o] && a[o + 5] !== 1) ids.push(a[o]);
  const feeding: number[] = [];
  for (let o = 0; o < a.length; o += stride) if (a[o] && a[o + 5] === 2) feeding.push(a[o]);
  const list = feeding.length ? feeding : ids;
  set({ selected: list[Math.floor(Math.random() * list.length)] ?? 0 });
}

export const command = (c: Command) => universes.get(get().active)?.command(c);

// ---------- saving ----------

const infoOf = (w: World, data: ArrayBuffer, day: number, population: number): db.SaveInfo => ({
  id: w.id,
  name: w.name,
  parent: w.parent,
  change: w.change,
  savedAt: Date.now(),
  day,
  population,
  bytes: data.byteLength,
});

export async function refreshSaves(): Promise<void> {
  set({ saves: (await db.all('saves')).sort((a, b) => b.savedAt - a.savedAt) });
}

/** Save every open world in place. */
export async function autosave(): Promise<void> {
  try {
    await Promise.all(
      get()
        .worlds.filter((w) => !w.replay && w.ready)
        .map(async (w) => {
          const { data, day, population } = await universes.get(w.id)!.save();
          const now = get().worlds.find((q) => q.id === w.id);
          if (now) await db.storeWorld(infoOf(now, data, day, population), data);
        }),
    );
    remember('drosophila.last', {
      id: get().worlds.find((w) => w.id === get().active && !w.replay)?.id ?? get().worlds[0]?.id,
    });
    await refreshSaves();
  } catch (e) {
    notify(`The terrarium could not be saved: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export async function snapshot(id = get().active): Promise<void> {
  const w = get().worlds.find((q) => q.id === id);
  if (!w || w.replay) return;
  const { data, day, population } = await universes.get(id)!.save();
  await db.storeWorld(
    { ...infoOf(w, data, day, population), id: uid(), of: w.id, name: `${w.name}, day ${day.toFixed(1)}` },
    data,
  );
  await refreshSaves();
  notify('Snapshot saved.');
}

export function createWorld(name: string, cfg: Partial<SimConfig> = {}): void {
  const id = uid();
  add({ id, name }, newWorld({ ...DEFAULT_CONFIG, ...cfg }));
  view.activate(id);
}

/** Longest stretch simulated when a terrarium is reopened: two simulated days. */
export const CATCH_UP_LIMIT = 480;

export async function openSave(info: db.SaveInfo, catchUp = false): Promise<void> {
  if (get().worlds.some((w) => w.id === info.id)) {
    view.activate(info.id);
    return;
  }
  const record = await db.get('data', info.id);
  if (!record) {
    notify('That save is missing from this browser.');
    return;
  }
  const away = catchUp ? Math.min(CATCH_UP_LIMIT, (Date.now() - info.savedAt) / 1000) : 0;
  const id = info.of ? uid() : info.id;
  add(
    { id, name: info.name, parent: info.parent, change: info.change },
    { type: 'load', data: record.data, catchUp: away > 20 ? away : 0 },
  );
  view.activate(id);
}

export function closeWorld(id: string): void {
  universes.get(id)?.close();
  universes.delete(id);
  const worlds = get().worlds.filter((w) => w.id !== id);
  set((s) => ({ worlds, beside: s.beside === id ? null : s.beside }));
  if (get().active === id && worlds.length) view.activate(worlds[worlds.length - 1].id);
}

export async function removeSave(id: string): Promise<void> {
  await db.dropWorld(id);
  await refreshSaves();
}

export function rename(id: string, name: string): void {
  patch(id, { name });
}

/** Copy the active world as it stands and change one thing in the copy. */
export async function branch(change: Command[], label: string, alone = false): Promise<void> {
  const s = get();
  const w = activeWorld(s)!;
  const { data } = await universes.get(w.id)!.save();
  const id = uid();
  add(
    { id, name: `${w.name}: ${label}`, parent: w.name, change: label, journal: [] },
    { type: 'load', data, set: change, alone },
  );
  view.beside(id);
}

export async function openReplay(world: string, d: Discovery): Promise<void> {
  const r = await db.get('replays', db.replayKey(world, d));
  if (!r) {
    notify(
      'No recording was kept for this entry. One is made only when a snapshot existed before the event.',
    );
    return;
  }
  get()
    .worlds.filter((w) => w.replay)
    .forEach((w) => closeWorld(w.id));
  const id = uid();
  add(
    { id, name: `Replay of #${d.number}`, replay: { title: d.title, of: world } },
    { type: 'load', data: r.data, replay: { commands: r.commands, until: r.until } },
  );
  set({ running: true, speed: 1, section: null, camera: 'terrarium', toast: null });
  view.activate(id);
}

export function importSave(name: string, data: ArrayBuffer): void {
  try {
    readHeader(data);
  } catch (e) {
    notify(e instanceof Error ? e.message : String(e));
    return;
  }
  const id = uid();
  add({ id, name }, { type: 'load', data });
  view.activate(id);
}

/** Start with the terrarium that was open last, or a new one. */
export async function boot(): Promise<void> {
  if (get().booted) return;
  set({ booted: true });
  await refreshSaves().catch(() => {});
  const last = recall<{ id?: string }>('drosophila.last', {}).id;
  const saves = get().saves.filter((s) => !s.of);
  const info = saves.find((s) => s.id === last) ?? saves[0];
  if (info) await openSave(info, get().settings.catchUp);
  if (!get().worlds.length) createWorld('First terrarium', { seed: 1 + Math.floor(Math.random() * 1e6) });
  setInterval(() => document.hidden || void autosave(), 60_000);
  document.addEventListener('visibilitychange', () => document.hidden && void autosave());
}
