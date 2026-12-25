import { useEffect, useRef } from 'react';
import { INPUTS, NI, OUTPUTS } from '../simulation/evolution/genome';
import { FEATURES } from '../simulation/senses/features';
import { universes, useApp } from '../store/app';
import type { Detail } from '../workers/protocol';
import { useWidth } from '../components/charts';

const AMBER = [226, 160, 74];
const CYAN = [92, 184, 214];
const IVORY = [236, 230, 214];
const ink = (c: number[], a: number) =>
  `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const LOOKS = [
  'nothing',
  'a projected light',
  'a platform tile',
  'fruit',
  'a stone or mushroom',
  'another agent',
  'a vibration',
  'a chemical',
];

interface Trace {
  value: number;
  dopamine: number;
  outputs: number[];
}

function paint(
  g: CanvasRenderingContext2D,
  W: number,
  H: number,
  d: Detail,
  wiring: Uint8Array,
  past: Trace[],
): void {
  g.clearRect(0, 0, W, H);
  const wide = W > 520;
  const strip = Math.min(110, H * 0.24);
  const top = 26;
  const bottom = H - strip - 14;
  const span = bottom - top;
  const font = `${wide ? 11 : 9.5}px "Hanken Grotesk Variable", sans-serif`;
  g.font = font;
  g.textBaseline = 'middle';
  const X = wide
    ? [118, W * 0.3, W * 0.49, W * 0.56, W * 0.78, W - 62]
    : [W * 0.05, W * 0.26, W * 0.47, W * 0.55, W * 0.76, W - 44];

  // Memory circuit: channels, Kenyon cells, learned value.
  const K = d.short.length;
  const cols = 8;
  const rows = Math.ceil(K / cols);
  const cell = (c: number): [number, number] => [
    X[1] + ((c % cols) - (cols - 1) / 2) * (wide ? 13 : 8.5),
    top + ((Math.floor(c / cols) + 0.5) / rows) * span,
  ];
  const channel = (f: number) => top + ((f + 0.5) / FEATURES.length) * span;
  const active = new Set(d.active);
  g.lineWidth = 1;
  active.forEach((c) => {
    const [x, y] = cell(c);
    for (let j = 0; j < 5; j++) {
      const f = wiring[c * 5 + j];
      const v = d.features[f];
      if (v < 0.03) continue;
      g.strokeStyle = ink(IVORY, 0.12 + 0.6 * v);
      g.lineWidth = 0.6 + 1.4 * v;
      g.beginPath();
      g.moveTo(X[0] + 5, channel(f));
      g.bezierCurveTo((X[0] + x) / 2, channel(f), (X[0] + x) / 2, y, x, y);
      g.stroke();
    }
  });
  g.textAlign = 'right';
  FEATURES.forEach((name, f) => {
    const v = Math.min(1, d.features[f] ?? 0);
    g.fillStyle = ink(IVORY, 0.16 + 0.84 * v);
    g.beginPath();
    g.arc(X[0], channel(f), 2 + 2.6 * v, 0, 7);
    g.fill();
    if (!wide) return;
    g.fillStyle = ink(IVORY, v > 0.03 ? 0.92 : 0.42);
    g.fillText(name, X[0] - 9, channel(f));
  });
  const heart: [number, number] = [X[2], top + span * 0.5];
  for (let c = 0; c < K; c++) {
    const [x, y] = cell(c);
    const w = d.short[c] + d.long[c];
    const on = active.has(c);
    if (on) {
      g.strokeStyle = ink(w >= 0 ? AMBER : CYAN, 0.2 + 0.8 * Math.min(1, Math.abs(w)));
      g.lineWidth = 0.7 + 3 * Math.min(1, Math.abs(w));
      g.beginPath();
      g.moveTo(x, y);
      g.bezierCurveTo((x + heart[0]) / 2, y, (x + heart[0]) / 2, heart[1], heart[0], heart[1]);
      g.stroke();
    }
    g.fillStyle =
      Math.abs(w) < 0.015
        ? ink(IVORY, 0.14)
        : ink(w > 0 ? AMBER : CYAN, 0.2 + 0.8 * Math.min(1, Math.abs(w) * 1.3));
    g.beginPath();
    g.arc(x, y, on ? 4.2 : 2.6, 0, 7);
    g.fill();
    if (!on) continue;
    g.strokeStyle = ink(IVORY, 0.95);
    g.lineWidth = 1.3;
    g.stroke();
  }
  const surge = Math.min(1, Math.abs(d.dopamine) * 1.4);
  if (surge > 0.03) {
    const f = g.createRadialGradient(...heart, 2, ...heart, 44);
    f.addColorStop(0, ink(d.dopamine > 0 ? AMBER : CYAN, 0.55 * surge));
    f.addColorStop(1, ink(AMBER, 0));
    g.fillStyle = f;
    g.fillRect(heart[0] - 44, heart[1] - 44, 88, 88);
  }
  g.fillStyle = ink(d.value >= 0 ? AMBER : CYAN, 0.35 + 0.65 * Math.min(1, Math.abs(d.value) * 2));
  g.beginPath();
  g.arc(...heart, 6 + 9 * Math.min(1, Math.abs(d.value)), 0, 7);
  g.fill();

  // Motor circuit: inputs, recurrent units, actions. Line width is weight times activity.
  const n = d.hidden.length;
  const input = (i: number) => top + ((i + 0.5) / NI) * span;
  const unit = (h: number) => top + ((h + 0.5) / n) * span;
  const act = (o: number) => top + ((o + 0.5) / OUTPUTS.length) * span;
  const wire = (x1: number, y1: number, x2: number, y2: number, flow: number) => {
    const k = Math.min(1, Math.abs(flow));
    if (k < 0.06) return;
    g.strokeStyle = ink(flow > 0 ? AMBER : CYAN, 0.08 + 0.6 * k);
    g.lineWidth = 0.4 + 2.2 * k;
    g.beginPath();
    g.moveTo(x1, y1);
    g.bezierCurveTo((x1 + x2) / 2, y1, (x1 + x2) / 2, y2, x2, y2);
    g.stroke();
  };
  for (let i = 0; i < NI; i++) {
    for (let o = 0; o < OUTPUTS.length; o++)
      wire(X[3], input(i), X[5], act(o), d.skip[o * NI + i] * d.input[i] * 0.5);
    for (let h = 0; h < n; h++) wire(X[3], input(i), X[4], unit(h), d.into[h * NI + i] * d.input[i]);
  }
  for (let h = 0; h < n; h++)
    for (let o = 0; o < OUTPUTS.length; o++)
      wire(X[4], unit(h), X[5], act(o), d.out[o * n + h] * d.hidden[h]);
  const dot = (x: number, y: number, v: number, r: number) => {
    const k = Math.min(1, Math.abs(v));
    g.fillStyle = k < 0.02 ? ink(IVORY, 0.2) : ink(v > 0 ? AMBER : CYAN, 0.3 + 0.7 * k);
    g.beginPath();
    g.arc(x, y, r + 2 * k, 0, 7);
    g.fill();
  };
  g.textAlign = 'left';
  for (let i = 0; i < NI; i++) {
    dot(X[3], input(i), d.input[i], 2.2);
    if (wide && Math.abs(d.input[i]) > 0.12) {
      g.fillStyle = ink(IVORY, 0.72);
      g.fillText(INPUTS[i], X[3] + 8, input(i));
    }
  }
  for (let h = 0; h < n; h++) dot(X[4], unit(h), d.hidden[h], 3.4);
  const chosen = [
    d.mode === 0 ? 1 : -1,
    d.mode === 1 ? 2 : -1,
    d.mode === 2 ? 3 : -1,
    d.mode === 3 ? 4 : -1,
    d.mode === 4 ? 5 : -1,
  ];
  OUTPUTS.forEach((name, o) => {
    dot(X[5], act(o), Math.tanh(d.output[o]), 4.5);
    g.fillStyle = ink(IVORY, chosen.includes(o) ? 1 : 0.6);
    g.fillText(name, X[5] + 11, act(o));
  });

  g.fillStyle = ink(IVORY, 0.72);
  g.textAlign = 'center';
  (wide
    ? [
        [X[0], 'What it attends to'],
        [X[1], 'Kenyon cells'],
        [X[2], 'Value'],
        [X[3] + 14, 'Senses'],
        [X[4], 'Recurrent'],
        [X[5], 'Action'],
      ]
    : [
        [X[1], 'Memory cells'],
        [X[2], 'Value'],
        [X[4], 'Controller'],
      ]
  ).forEach(([x, t]) => g.fillText(t as string, x as number, 10));

  // The last few seconds, one row for each quantity.
  const y0 = H - strip;
  const lanes: [string, number[], number[]][] = [
    ['value', past.map((p) => p.value), AMBER],
    ['reward error', past.map((p) => p.dopamine), CYAN],
    ['walk', past.map((p) => Math.tanh(p.outputs[1])), IVORY],
    ['fly', past.map((p) => Math.tanh(p.outputs[2])), IVORY],
    ['feed', past.map((p) => Math.tanh(p.outputs[3])), IVORY],
  ];
  const lane = strip / lanes.length;
  const left = wide ? 118 : 66;
  g.textAlign = 'right';
  lanes.forEach(([name, v, c], k) => {
    const y = y0 + (k + 0.5) * lane;
    g.fillStyle = ink(IVORY, 0.72);
    g.fillText(name, left - 8, y);
    g.strokeStyle = ink(IVORY, 0.12);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(left, y);
    g.lineTo(W - 8, y);
    g.stroke();
    g.strokeStyle = ink(c, 0.95);
    g.lineWidth = 1.5;
    g.beginPath();
    v.forEach((q, i) =>
      g[i ? 'lineTo' : 'moveTo'](
        left + (i / 239) * (W - 8 - left),
        y - Math.max(-1, Math.min(1, q)) * lane * 0.44,
      ),
    );
    g.stroke();
  });
}

/** The controller of one agent, drawn from the numbers the simulation is using at this moment. */
export function Brain({ id, height = 420 }: { id: number; height?: number }) {
  const [ref, width] = useWidth();
  const canvas = useRef<HTMLCanvasElement>(null);
  const says = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const c = canvas.current!;
    const g = c.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = width * dpr;
    c.height = height * dpr;
    g.scale(dpr, dpr);
    const past: Trace[] = [];
    let last: Detail | undefined;
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const s = useApp.getState();
      const d = s.details.get(id);
      const wiring = universes.get(s.active)?.scene?.wiring;
      if (!d?.alive || !wiring || d === last) return;
      last = d;
      past.push({ value: d.value, dopamine: d.dopamine, outputs: [...d.output] });
      if (past.length > 240) past.shift();
      paint(g, width, height, d, wiring, past);
      if (says.current) {
        const drive =
          Math.abs(d.drive) < 0.08
            ? 'without a goal'
            : d.drive > 0
              ? 'turning toward something'
              : 'turning away from something';
        says.current.textContent = `Looking at ${LOOKS[d.fixKind]}. Learned value ${d.value.toFixed(2)}, novelty ${d.novelty.toFixed(2)}, ${drive}.`;
      }
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [id, width, height]);
  return (
    <div ref={ref} className="brain">
      <canvas
        ref={canvas}
        style={{ width, height }}
        role="img"
        aria-label={`Live activity of the controller of agent ${id}`}
      />
      <p ref={says} className="note" />
    </div>
  );
}

export const BrainKey = () => (
  <p className="note">
    Every line is a real weight multiplied by real activity: amber raises, blue lowers. The layout is inspired
    by the insect mushroom body. It is not a model of a real fly's brain and has not been validated against
    one.
  </p>
);
