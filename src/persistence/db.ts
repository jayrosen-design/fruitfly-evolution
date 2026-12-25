import type { Discovery } from '../simulation/analytics/discovery';
import type { Report } from '../simulation/experiments/report';
import type { Command } from '../simulation/world';

export interface SaveInfo {
  id: string;
  name: string;
  /** Set on a snapshot: the terrarium it was taken from. */
  of?: string;
  /** Set on a branch: the name of the world it left, and what was changed. */
  parent?: string;
  change?: string;
  savedAt: number;
  day: number;
  population: number;
  bytes: number;
}
export interface ReplayRecord {
  key: string;
  data: ArrayBuffer;
  commands: { tick: number; command: Command }[];
  until: number;
}
export interface ReportRecord {
  key: string;
  at: number;
  population: string;
  report: Report;
}
export interface NoteRecord {
  key: string;
  at: number;
  day: number;
  text: string;
  /** Number of the finding this note is about, if any. */
  about?: number;
  terrarium: string;
}
interface Tables {
  saves: SaveInfo;
  data: { id: string; data: ArrayBuffer };
  replays: ReplayRecord;
  reports: ReportRecord;
  notes: NoteRecord;
}
type Table = keyof Tables;
const KEY: Record<Table, string> = { saves: 'id', data: 'id', replays: 'key', reports: 'key', notes: 'key' };

/** Used when the browser refuses IndexedDB, as in some private windows. Nothing then survives a reload. */
const memory: { [T in Table]: Map<string, Tables[T]> } = {
  saves: new Map(),
  data: new Map(),
  replays: new Map(),
  reports: new Map(),
  notes: new Map(),
};
export let persistent = true;

let opening: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  opening ??= new Promise((resolve) => {
    const fail = () => {
      persistent = false;
      resolve(null);
    };
    try {
      const r = indexedDB.open('drosophila', 1);
      r.onupgradeneeded = () =>
        (Object.keys(KEY) as Table[]).forEach((t) => r.result.createObjectStore(t, { keyPath: KEY[t] }));
      r.onsuccess = () => resolve(r.result);
      r.onerror = fail;
      r.onblocked = fail;
    } catch {
      fail();
    }
  });
  return opening;
}

async function run<T extends Table, R>(
  table: T,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest,
  fallback: () => R,
): Promise<R> {
  const db = await open();
  if (!db) return fallback();
  return new Promise((resolve, reject) => {
    const t = db.transaction(table, mode);
    const r = fn(t.objectStore(table));
    t.oncomplete = () => resolve(r.result as R);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const put = <T extends Table>(table: T, value: Tables[T]) =>
  run<T, unknown>(
    table,
    'readwrite',
    (s) => s.put(value),
    () => memory[table].set((value as unknown as Record<string, string>)[KEY[table]], value),
  );
export const get = <T extends Table>(table: T, key: string) =>
  run<T, Tables[T] | undefined>(
    table,
    'readonly',
    (s) => s.get(key),
    () => memory[table].get(key),
  );
export const all = <T extends Table>(table: T) =>
  run<T, Tables[T][]>(
    table,
    'readonly',
    (s) => s.getAll(),
    () => [...memory[table].values()],
  );
export const drop = <T extends Table>(table: T, key: string) =>
  run<T, unknown>(
    table,
    'readwrite',
    (s) => s.delete(key),
    () => memory[table].delete(key),
  );

export const replayKey = (terrarium: string, d: Pick<Discovery, 'number'>) => `${terrarium}/${d.number}`;

export async function storeWorld(info: SaveInfo, data: ArrayBuffer): Promise<void> {
  await put('data', { id: info.id, data });
  await put('saves', info);
}

export async function dropWorld(id: string): Promise<void> {
  await Promise.all([drop('data', id), drop('saves', id)]);
  const replays = await all('replays');
  await Promise.all(replays.filter((r) => r.key.startsWith(`${id}/`)).map((r) => drop('replays', r.key)));
}
