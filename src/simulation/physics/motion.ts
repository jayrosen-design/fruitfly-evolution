import { MODE } from '../agents/population';
import { fruitRadius, taste } from '../environment/fruit';
import { G, NG, NO } from '../evolution/genome';
import type { World } from '../world';

const WALK_SPEED = 2.1;
const FLY_SPEED = 8.5;
/** Energy per second. A resting fly starves in about four days, a constantly flying one in under a day. */
const COST = { base: 0.0011, walk: 0.0007, fly: 0.0034 };
const BITE = 0.055;

const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Row in `w.fruit` within reach of an agent, or -1. */
export function fruitAt(w: World, x: number, z: number): number {
  for (let f = 0; f < w.fruit.length; f++) {
    const q = w.fruit[f];
    if ((q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + 0.25) ** 2) return f;
  }
  return -1;
}

/** Turn motor outputs into movement, feeding and energy use. */
export function move(w: World, i: number, dt: number): void {
  const p = w.pop;
  const { cfg, rng } = w;
  const o = i * NO;
  const turn = p.output[o];
  const walk = p.output[o + 1];
  const fly = p.output[o + 2];
  const feed = p.output[o + 3];
  const rest = p.output[o + 4];
  const groom = p.output[o + 5];
  const gene = i * NG;
  const startled = p.startle[i] > 0.4;
  let mode = p.mode[i];
  p.modeTime[i] += dt;

  const food = mode === MODE.FLY ? -1 : p.foodRow[i];
  if (mode === MODE.FLY) {
    if (fly < -0.15 && p.modeTime[i] > 0.6) p.altitude[i] = -1;
    else if (fly > 0.3 && p.altitude[i] < 0) p.altitude[i] = rng.range(2, 9);
  } else if (startled || (fly > 0.35 && mode === MODE.WALK)) {
    mode = MODE.FLY;
    p.altitude[i] = rng.range(2, 9);
  } else if (food >= 0 && feed > 0) mode = MODE.FEED;
  else if (mode === MODE.FEED) mode = MODE.WALK;
  else if (rest > (mode === MODE.REST ? -0.4 : 0.1)) mode = MODE.REST;
  else if (groom > (mode === MODE.GROOM ? -0.5 : 0.1)) mode = MODE.GROOM;
  else mode = MODE.WALK;
  if (mode !== p.mode[i]) {
    if (mode === MODE.FEED) {
      p.meals[i]++;
      w.emit({ type: 'meal', id: p.id[i], fruit: w.fruit[food].id, x: p.x[i], z: p.z[i] });
    }
    p.mode[i] = mode;
    p.modeTime[i] = 0;
  }

  const pace = p.genes[gene + G.speed];
  let v = 0;
  if (mode === MODE.WALK) v = WALK_SPEED * pace * Math.max(0, Math.min(1.3, walk));
  else if (mode === MODE.FLY) v = FLY_SPEED * pace * (p.altitude[i] < 0 ? 0.5 : 1);
  p.speed[i] += (v - p.speed[i]) * (mode === MODE.FLY ? 0.25 : 0.5);
  if (mode <= MODE.FLY)
    p.heading[i] = angle(p.heading[i] + Math.tanh(turn) * (mode === MODE.FLY ? 4.5 : 3.4) * dt);

  const step = p.speed[i] * dt;
  const x0 = p.x[i];
  let x = x0 + Math.cos(p.heading[i]) * step;
  let z = p.z[i] + Math.sin(p.heading[i]) * step;
  const hw = cfg.width / 2 - 0.35;
  const hd = cfg.depth / 2 - 0.35;
  const hit = Math.abs(x) > hw || Math.abs(z) > hd;
  x = Math.max(-hw, Math.min(hw, x));
  z = Math.max(-hd, Math.min(hd, z));
  let blocked = false;
  if (cfg.barrier !== 'none') {
    const side = x0 >= 0 ? 1 : -1;
    if (x * side < 0.3) {
      x = side * 0.3;
      blocked = true;
    }
  }
  if ((hit || blocked) && mode === MODE.FLY)
    p.heading[i] = angle(p.heading[i] + (rng.next() < 0.5 ? 1 : -1) * 0.5);
  p.x[i] = x;
  p.z[i] = z;
  p.travelled[i] += step;
  p.gait[i] = (p.gait[i] + step * 1.6) % 1000;

  const ground = w.terrain.height(x, z);
  if (mode === MODE.FLY) {
    const target = p.altitude[i] < 0 ? ground - 1 : Math.min(cfg.height - 1.5, ground + p.altitude[i]);
    p.climb[i] += (Math.max(-6, Math.min(6, (target - p.y[i]) * 2)) - p.climb[i]) * 0.3;
    p.y[i] += p.climb[i] * dt;
    if (p.y[i] <= ground + 0.02) {
      p.y[i] = ground;
      if (p.altitude[i] < 0) {
        p.mode[i] = MODE.WALK;
        p.modeTime[i] = 0;
        p.climb[i] = 0;
        p.speed[i] *= 0.3;
      }
    }
  } else {
    p.y[i] = ground;
    p.climb[i] = 0;
  }

  let reward = 0;
  if (mode === MODE.FEED && food >= 0) {
    const f = w.fruit[food];
    const t = taste(f);
    const bite = Math.min(f.mass, BITE * dt);
    if (t > 0) {
      f.mass -= bite;
      const hunger = Math.max(0, Math.min(1, (0.95 - p.energy[i]) / 0.8));
      if (cfg.metabolism) p.energy[i] = Math.min(1, p.energy[i] + bite * t);
      p.eaten[i] += bite * t;
      reward = t * (0.6 + 0.4 * hunger);
    }
    f.r = fruitRadius(f.kind, f.mass, f.mass0);
  } else if (food >= 0 && taste(w.fruit[food]) < 0) reward = -0.7;
  p.reward[i] = reward;

  if (cfg.metabolism) {
    const heat = w.metabolicRate;
    const use =
      COST.base * (mode === MODE.REST ? 0.7 : 1) +
      (mode === MODE.WALK ? COST.walk * pace : 0) +
      (mode === MODE.FLY ? COST.fly * pace * pace : 0);
    p.energy[i] = Math.max(0, p.energy[i] - use * heat * dt);
    if (p.energy[i] <= 0) p.health[i] -= dt / 40;
    else if (p.health[i] < 1) p.health[i] = Math.min(1, p.health[i] + dt / 120);
  }
  p.fatigue[i] = Math.max(
    0,
    Math.min(
      1,
      p.fatigue[i] + (mode === MODE.REST ? -dt / (0.22 * cfg.dayLength) : dt / (0.85 * cfg.dayLength)),
    ),
  );
}
