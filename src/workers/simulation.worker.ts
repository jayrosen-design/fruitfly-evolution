import type { Discovery } from '../simulation/analytics/discovery';
import { valuesOf } from '../simulation/analytics/knowledge';
import { clusters, describeRoles } from '../simulation/analytics/society';
import { LOG_LENGTH, type Column } from '../simulation/agents/population';
import { signalName, type SignalSpec } from '../simulation/communication/signals';
import { mean } from '../simulation/analytics/stats';
import { NG, NI, NO, NC, NS } from '../simulation/evolution/genome';
import { Laboratory } from '../simulation/laboratory';
import { NF } from '../simulation/senses/features';
import { World, type Command } from '../simulation/world';
import { Lesson } from './lesson';
import {
  FRAME,
  STRIDE,
  type Detail,
  type FromWorker,
  type Speed,
  type Topic,
  type ToWorker,
} from './protocol';

/** One universe. It owns a laboratory, paces it against the clock and reports what the interface asked to see. */
let lab: Laboratory;
let running = false;
let speed: Speed = 1;
let owed = 0;
let last = performance.now();
let topics: Topic[] = [];
let overlay: { fields: boolean; value: SignalSpec | null } = { fields: false, value: null };
/** Learned value of the overlay's signal, by agent row. */
let values = new Float32Array(0);
let lesson: Lesson | null = null;
let replay: { commands: { tick: number; command: Command }[]; until: number } | null = null;
let pulses: { x: number; z: number; signal: number }[] = [];
const spare: ArrayBuffer[] = [];

const send = (m: FromWorker, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(m, transfer);

const FRAME_MS = 32;
let lastFrame = 0;
let lastTick = -1;
let lastStatus = 0;
let lastTopics = 0;
let fruitStamp = '';
const meter = { ticks: 0, busy: 0, since: performance.now(), rate: 0, load: 0 };

function frame(): void {
  const w = lab.world;
  const p = w.pop;
  const bytes = p.cap * STRIDE * 4;
  let buffer = spare.pop();
  if (!buffer || buffer.byteLength !== bytes) buffer = new ArrayBuffer(bytes);
  const a = new Float32Array(buffer);
  a.fill(0);
  for (let n = 0; n < p.count; n++) {
    const i = p.rows[n];
    const o = i * STRIDE;
    a[o + FRAME.id] = p.id[i];
    a[o + FRAME.x] = p.x[i];
    a[o + FRAME.y] = p.y[i];
    a[o + FRAME.z] = p.z[i];
    a[o + FRAME.heading] = p.heading[i];
    a[o + FRAME.mode] = p.mode[i];
    a[o + FRAME.gait] = p.gait[i];
    a[o + FRAME.tint] = p.gene(i, 'tint');
    a[o + FRAME.energy] = p.energy[i];
    a[o + FRAME.side] = p.homeSide[i];
    a[o + FRAME.emission] = w.time - p.lastEmissionTime[i] < 1 ? p.lastEmission[i] : 0;
    a[o + FRAME.speed] = p.speed[i];
    a[o + FRAME.value] = values[i] ?? 0;
    a[o + FRAME.generation] = p.generation[i];
  }
  const fields = overlay.fields ? w.fields.data.slice() : undefined;
  const tiles = Float32Array.from(w.tileLit, (t) => Math.max(0, t - w.time));
  send(
    {
      type: 'frame',
      agents: a,
      tick: w.tick,
      time: w.time,
      light: w.light,
      tiles,
      signals: w.signals,
      fields,
      pulses,
    },
    fields ? [buffer, fields.buffer] : [buffer],
  );
  pulses = [];
}

function things(): void {
  const w = lab.world;
  const stamp = `${w.fruit.map((f) => `${f.id}:${f.mass.toFixed(1)}:${(f.age / f.span).toFixed(2)}`).join()}|${w.eggs.length}`;
  if (stamp === fruitStamp) return;
  fruitStamp = stamp;
  send({ type: 'things', fruit: w.fruit, eggs: w.eggs.map(({ x, z }) => ({ x, z })) });
}

function status(): void {
  const w = lab.world;
  const {
    learning,
    socialLearning,
    communication,
    autoFood,
    reproduction,
    mortality,
    barrier,
    memorySpan,
    foodPerDay,
    mutation,
  } = w.cfg;
  send({
    type: 'status',
    status: {
      tick: w.tick,
      time: w.time,
      day: w.day,
      population: w.pop.count,
      eggs: w.eggs.length,
      births: w.totals.births,
      deaths: w.totals.deaths,
      maxGeneration: w.totals.maxGeneration,
      light: w.light,
      running,
      rate: meter.rate,
      load: meter.load,
      cfg: {
        learning,
        socialLearning,
        communication,
        autoFood,
        reproduction,
        mortality,
        barrier,
        memorySpan,
        foodPerDay,
        mutation,
      },
      disturbances: w.disturbances,
      lesson: lesson?.state ?? null,
      replay: replay && { until: replay.until },
    },
  });
}

function details(): void {
  const w = lab.world;
  const p = w.pop;
  if (!w.watched.size) return;
  const rows = [...p.rows.slice(0, p.count)];
  const geneMeans = Float32Array.from({ length: NG }, (_, g) => mean(rows.map((i) => p.genes[i * NG + g])));
  const out: Detail[] = [];
  w.watched.forEach((features, id) => {
    const i = p.rowOf(id);
    const ancestor = lab.society.data.ancestry.findLast((q) => q.id === id);
    if (i < 0) {
      const none = new Float32Array(0);
      out.push({
        id,
        alive: false,
        generation: ancestor?.generation ?? 0,
        parents: [ancestor?.a ?? 0, ancestor?.b ?? 0],
        children: [],
        age: ancestor ? ancestor.died - ancestor.born : 0,
        energy: 0,
        fatigue: 0,
        health: 0,
        mode: 0,
        meals: 0,
        signals: 0,
        presses: 0,
        observed: 0,
        travelled: 0,
        genes: none,
        geneMeans,
        input: none,
        hidden: none,
        output: none,
        features: none,
        active: new Uint8Array(0),
        short: none,
        long: none,
        dopamine: 0,
        reward: 0,
        value: 0,
        novelty: 0,
        fixKind: 0,
        fixRef: 0,
        drive: 0,
        signalLearned: none,
        skip: none,
        into: none,
        out: none,
        log: [],
      });
      return;
    }
    const cut = <T extends Column>(c: T, n: number) => c.slice(i * n, i * n + n) as T;
    const total = p.logCount[i];
    const n = Math.min(LOG_LENGTH, total);
    out.push({
      id,
      alive: true,
      generation: p.generation[i],
      parents: [p.parentA[i], p.parentB[i]],
      children: lab.society.data.ancestry.filter((q) => q.a === id || q.b === id).map((q) => q.id),
      age: p.age[i],
      energy: p.energy[i],
      fatigue: p.fatigue[i],
      health: p.health[i],
      mode: p.mode[i],
      meals: p.meals[i],
      signals: p.signals[i],
      presses: p.presses[i],
      observed: p.observed[i],
      travelled: p.travelled[i],
      genes: cut(p.genes, NG),
      geneMeans,
      input: cut(p.input, NI),
      hidden: cut(p.hidden, p.H),
      output: cut(p.output, NO),
      features: features.slice(),
      active: cut(p.active, p.k),
      short: cut(p.wShort, p.K),
      long: cut(p.wLong, p.K),
      dopamine: p.dopamine[i],
      reward: p.reward[i],
      value: p.fixValue[i],
      novelty: p.fixNovelty[i],
      fixKind: p.fixKind[i],
      fixRef: p.fixRef[i],
      drive: p.goalU[i],
      signalLearned: cut(p.signalLearned, NC * NS),
      skip: cut(p.wSkip, NI * NO),
      into: cut(p.wIn, NI * p.H),
      out: cut(p.wOut, p.H * NO),
      log: Array.from({ length: n }, (_, k) => {
        const o = (i * LOG_LENGTH + ((total - n + k) % LOG_LENGTH)) * 3;
        return [p.log[o], p.log[o + 1], p.log[o + 2]] as [number, number, number];
      }),
    });
  });
  send({ type: 'details', details: out });
}

function report(): void {
  const { world: w, society, rosetta } = lab;
  const p = w.pop;
  if (overlay.value) {
    values = new Float32Array(p.cap);
    valuesOf(w, overlay.value).forEach((v, n) => {
      values[p.rows[n]] = v;
    });
  }
  const heat = () => ({
    heat: Float32Array.from(society.data.heat),
    heatSize: [society.nx, society.nz] as [number, number],
  });
  topics.forEach((topic) => {
    if (topic === 'rosetta')
      send({
        type: 'topic',
        topic,
        data: rosetta.data,
        knowledge: rosetta.knowledge(),
        bits: rosetta.informationBits(),
      });
    if (topic === 'society') {
      const roles = describeRoles(w, society);
      const { contacts, messages } = society.save();
      const strongest = (e: typeof contacts) => [...e].sort((a, b) => b.w - a.w).slice(0, 400);
      const living = [...p.rows.slice(0, p.count)].flatMap((i) => {
        const r = society.repertoires.get(p.id[i]);
        return r ? [[p.id[i], ...r]] : [];
      });
      const { barrierSince, reunion } = lab.discoveries.data;
      send({
        type: 'topic',
        topic,
        contacts: strongest(contacts),
        messages: strongest(messages),
        roles,
        groups: clusters(w).map((g) => g.map((i) => p.id[i])),
        ...heat(),
        repertoires: living,
        reunited: !!reunion,
        separatedFor: barrierSince >= 0 ? w.time - barrierSince : 0,
      });
    }
    if (topic === 'individuals') {
      const list = [...p.rows.slice(0, p.count)].map((i) => ({
        id: p.id[i],
        age: p.age[i],
        generation: p.generation[i],
        energy: p.energy[i],
        meals: p.meals[i],
        signals: p.signals[i],
        presses: p.presses[i],
        observed: p.observed[i],
        travelled: p.travelled[i],
        mode: p.mode[i],
        side: p.homeSide[i],
      }));
      send({ type: 'topic', topic, list, roles: describeRoles(w, society) });
    }
    if (topic === 'history')
      send({
        type: 'topic',
        topic,
        history: society.data.history,
        ancestry: society.data.ancestry.slice(-1500),
        deathAges: society.data.deathAges,
        ...heat(),
      });
  });
}

/** Snapshot far enough before a finding to show what led up to it, with the commands needed to repeat it exactly. */
function announce(discovery: Discovery): void {
  if (replay) return;
  const w = lab.world;
  const from = lab.recent.findLast((r) => w.tick - r.tick > 300) ?? lab.recent[0];
  const data = from?.data.slice(0);
  send(
    {
      type: 'discovery',
      discovery,
      replay: data
        ? { data, commands: w.commandLog.filter((c) => c.tick >= from.tick), until: w.tick }
        : null,
    },
    data ? [data] : [],
  );
}

function attach(next: Laboratory): void {
  lab = next;
  const { world: w } = lab;
  w.on((e) => {
    if (e.type === 'signal' && pulses.length < 64) pulses.push({ x: e.x, z: e.z, signal: e.signal });
    else if (e.type === 'command' && e.command.do === 'pulse')
      pulses.push({ x: e.command.x, z: e.command.z, signal: 2 + e.command.pulses });
  });
  const { landmarks, platform, base, nx, nz } = w.terrain;
  send({ type: 'scene', scene: { cfg: w.cfg, landmarks, platform, base, nx, nz, wiring: w.kenyon.from } });
  send({ type: 'journal', discoveries: lab.discoveries.data.found });
  fruitStamp = '';
  things();
  frame();
  status();
}

function tick(): boolean {
  const { world: w } = lab;
  if (replay) {
    if (w.tick >= replay.until) {
      running = false;
      return false;
    }
    replay.commands.filter((c) => c.tick === w.tick).forEach((c) => lab.apply(c.command));
  } else if (lesson) {
    const due = lesson.step(w);
    if (due) due.forEach((c) => lab.apply(c));
    else lesson = null;
  }
  lab.step();
  meter.ticks++;
  return true;
}

function loop(): void {
  const now = performance.now();
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  const { dt } = lab.world.cfg;
  if (running) {
    owed = speed === 'max' ? 1e9 : Math.min(owed + (elapsed * speed) / dt, Math.max(2, (0.5 * speed) / dt));
    const until = now + (speed === 'max' || speed >= 100 ? 40 : 24);
    while (owed >= 1 && performance.now() < until) {
      owed--;
      if (!tick()) break;
    }
  }
  const busy = performance.now();
  meter.busy += busy - now;
  if (busy - meter.since > 1000) {
    meter.rate = (meter.ticks * dt * 1000) / (busy - meter.since);
    meter.load = meter.busy / (busy - meter.since);
    Object.assign(meter, { ticks: 0, busy: 0, since: busy });
  }
  if (lab.world.tick !== lastTick && busy - lastFrame >= FRAME_MS) {
    lastFrame = busy;
    lastTick = lab.world.tick;
    frame();
    details();
  }
  if (busy - lastStatus > 250) {
    lastStatus = busy;
    things();
    status();
  }
  if (topics.length + (overlay.value ? 1 : 0) && busy - lastTopics > 1000) {
    lastTopics = busy;
    report();
  }
  setTimeout(loop, running && owed >= 1 ? 0 : 8);
}

function load(m: Extract<ToWorker, { type: 'load' }>): void {
  const next = Laboratory.load(m.data, announce);
  lab = next;
  if (m.catchUp) {
    // Time that passed while the application was closed is simulated now, in full, up to a limit set by the caller.
    const total = Math.round(m.catchUp / next.world.cfg.dt);
    for (let n = 0; n < total; n++) {
      next.step();
      if (n % 200 === 0) send({ type: 'progress', done: n, total });
    }
    send({ type: 'progress', done: total, total });
  }
  m.set?.forEach((c) => next.apply(c));
  replay = m.replay ?? null;
  attach(next);
}

function handle(m: ToWorker): void {
  switch (m.type) {
    case 'start':
      attach(new Laboratory(new World(m.cfg), undefined, announce));
      loop();
      break;
    case 'load':
      load(m);
      loop();
      break;
    case 'run':
      if (!running && m.running) {
        last = performance.now();
        owed = 0;
      }
      running = m.running && !(replay && lab.world.tick >= replay.until);
      speed = m.speed;
      status();
      break;
    case 'step':
      tick();
      break;
    case 'command':
      lab.apply(m.command);
      lastTick = -1;
      break;
    case 'lesson':
      lesson = m.plan && new Lesson(m.plan, signalName(m.plan.spec), lab.world);
      status();
      break;
    case 'watch': {
      const { watched } = lab.world;
      [...watched.keys()].forEach((id) => m.ids.includes(id) || watched.delete(id));
      m.ids.forEach((id) => watched.has(id) || watched.set(id, new Float32Array(NF)));
      details();
      break;
    }
    case 'topics':
      topics = m.topics;
      report();
      break;
    case 'overlay':
      overlay = m;
      if (!m.value) values = new Float32Array(0);
      report();
      lastTick = -1;
      break;
    case 'annotate': {
      const { human, agent } = lab.rosetta.data;
      const h = human.find((e) => e.key === m.key);
      const a = agent.find((e) => e.name === m.key);
      if (h && m.meaning !== undefined) h.meaning = m.meaning;
      if (m.note !== undefined) [h, a].forEach((e) => e && Object.assign(e, { note: m.note }));
      report();
      break;
    }
    case 'save': {
      const data = lab.save();
      send({ type: 'saved', ticket: m.ticket, data, day: lab.world.day, population: lab.world.pop.count }, [
        data,
      ]);
      break;
    }
    default:
      if (spare.length < 3) spare.push(m.buffer);
  }
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  try {
    handle(e.data);
  } catch (error) {
    send({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
