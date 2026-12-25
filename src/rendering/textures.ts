import * as THREE from 'three';
import { outline, type ShapeName } from '../simulation/senses/shapes';
import { Rng } from '../simulation/rng';

const canvas = (w: number, h = w) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};

const texture = (c: HTMLCanvasElement, repeat = 0, colour = true) => {
  const t = new THREE.CanvasTexture(c);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
  }
  t.anisotropy = 4;
  return t;
};

/** Tileable fractal noise, 0 to 1. */
export function noiseField(n: number, cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(n * n);
  const rng = new Rng(seed);
  let amp = 1;
  let total = 0;
  for (let o = 0, c = cells; o < octaves; o++, c *= 2, amp *= 0.55) {
    const g = Float32Array.from({ length: c * c }, () => rng.next());
    total += amp;
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * c;
      const j = fy | 0;
      const v = fy - j;
      const sv = v * v * (3 - 2 * v);
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * c;
        const i = fx | 0;
        const u = fx - i;
        const su = u * u * (3 - 2 * u);
        const i1 = (i + 1) % c;
        const j1 = ((j + 1) % c) * c;
        const j0 = j * c;
        out[y * n + x] +=
          amp *
          ((g[j0 + i] * (1 - su) + g[j0 + i1] * su) * (1 - sv) +
            (g[j1 + i] * (1 - su) + g[j1 + i1] * su) * sv);
      }
    }
  }
  for (let k = 0; k < out.length; k++) out[k] /= total;
  return out;
}

/** Surface albedo and normal map from one height field. */
function relief(
  n: number,
  height: Float32Array,
  colour: (h: number, k: number) => [number, number, number],
  strength: number,
) {
  const [c, g] = canvas(n);
  const [d, q] = canvas(n);
  const a = g.createImageData(n, n);
  const b = q.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = y * n + x;
      const dx = height[y * n + ((x + 1) % n)] - height[y * n + ((x + n - 1) % n)];
      const dy = height[((y + 1) % n) * n + x] - height[((y + n - 1) % n) * n + x];
      const m = 1 / Math.hypot(dx * strength, dy * strength, 1);
      const col = colour(height[k], k);
      for (let i = 0; i < 3; i++) a.data[k * 4 + i] = col[i];
      a.data[k * 4 + 3] = 255;
      b.data[k * 4] = 128 - 127 * dx * strength * m;
      b.data[k * 4 + 1] = 128 + 127 * dy * strength * m;
      b.data[k * 4 + 2] = 127 + 127 * m;
      b.data[k * 4 + 3] = 255;
    }
  }
  g.putImageData(a, 0, 0);
  q.putImageData(b, 0, 0);
  return { map: texture(c, 1), normalMap: texture(d, 1, false) };
}

const mix = (a: number[], b: number[], t: number) =>
  a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t))) as [number, number, number];

export function soil() {
  const n = 512;
  const h = noiseField(n, 24, 4, 11);
  const large = noiseField(n, 5, 3, 12);
  const grit = noiseField(n, 128, 1, 13);
  const height = h.map((v, k) => v * 0.7 + (grit[k] > 0.72 ? 0.35 : 0) + large[k] * 0.3);
  return relief(
    n,
    height,
    (v, k) => {
      const base = mix([118, 100, 84], [176, 156, 132], (v - 0.3) * 1.5);
      return mix(base, grit[k] > 0.78 ? [214, 198, 172] : base, 0.6);
    },
    3.2,
  );
}

export function stone() {
  const n = 256;
  const h = noiseField(n, 6, 5, 21);
  const s = noiseField(n, 64, 1, 22);
  return relief(
    n,
    h,
    (v, k) =>
      mix(mix([120, 118, 114], [205, 200, 192], (v - 0.25) * 1.7), [235, 232, 224], s[k] > 0.8 ? 0.5 : 0),
    5,
  );
}

export function bark() {
  const n = 256;
  const a = noiseField(n, 5, 4, 31);
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      h[y * n + x] = Math.abs(Math.sin((x / n) * Math.PI * 14 + a[y * n + x] * 7)) * 0.7 + a[y * n + x] * 0.3;
  return relief(n, h, (v) => mix([84, 66, 52], [176, 148, 120], v), 3);
}

/** Skin with small pits, for citrus, and with speckles, for apples. */
export function peel(kind: 'pits' | 'speckle' | 'plain') {
  const n = 256;
  const f = noiseField(n, kind === 'pits' ? 48 : 90, 1, 41);
  const w = noiseField(n, 5, 3, 42);
  const h = f.map((v) => (kind === 'pits' ? 1 - Math.max(0, v - 0.55) * 2 : 0.5));
  return relief(
    n,
    h,
    (v, k) => {
      const s = 205 + 50 * w[k] - (kind === 'pits' ? (1 - v) * 40 : 0);
      const dot = kind === 'speckle' && f[k] > 0.86 ? 40 : 0;
      return [Math.min(255, s + dot), Math.min(255, s + dot), Math.min(255, s * 0.96 + dot)];
    },
    kind === 'pits' ? 0.5 : 0.2,
  );
}

export function strawberrySkin() {
  const [c, g] = canvas(256);
  g.fillStyle = '#d6d2cf';
  g.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 9; j++) {
    for (let i = 0; i < 12; i++) {
      const x = ((i + (j % 2) / 2) / 12) * 256;
      const y = ((j + 0.5) / 9) * 256;
      const r = g.createRadialGradient(x, y, 1, x, y, 11);
      r.addColorStop(0, 'rgba(70,20,20,.75)');
      r.addColorStop(1, 'rgba(70,20,20,0)');
      g.fillStyle = r;
      g.fillRect(x - 12, y - 12, 24, 24);
      g.fillStyle = '#ffe9a0';
      g.beginPath();
      g.ellipse(x, y, 2.4, 4.4, 0, 0, 7);
      g.fill();
    }
  }
  return texture(c, 1);
}

/** A wing seen flat: hinge at the left edge, membrane in the colour channels, veins darker. */
export function wing() {
  const [c, g] = canvas(256, 128);
  const shape = new Path2D(
    'M2 70 C 30 34, 90 12, 170 12 C 226 14, 254 40, 252 68 C 248 104, 200 122, 140 120 C 80 118, 30 104, 2 78 Z',
  );
  g.fillStyle = 'rgba(214,220,222,.3)';
  g.fill(shape);
  g.save();
  g.clip(shape);
  g.strokeStyle = 'rgba(84,58,34,.95)';
  g.lineWidth = 2.4;
  [
    'M2 68 C 60 26,130 16,214 22',
    'M2 71 C 70 42,150 36,246 50',
    'M2 74 C 70 62,160 62,252 74',
    'M2 77 C 60 86,130 94,222 106',
    'M30 84 C 60 104,90 112,130 118',
    'M118 42 L122 64',
    'M168 62 L160 97',
  ].forEach((d) => g.stroke(new Path2D(d)));
  g.restore();
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(70,48,30,.95)';
  g.stroke(shape);
  return texture(c);
}

export function leafShape(kind: 'live' | 'litter') {
  const [c, g] = canvas(128, 256);
  const p = new Path2D('M64 4 C 112 60, 122 150, 64 250 C 6 150, 16 60, 64 4 Z');
  const f = g.createLinearGradient(0, 0, 128, 0);
  const [a, b] = kind === 'live' ? ['#7fa06a', '#5f8450'] : ['#b98d5c', '#8a6238'];
  f.addColorStop(0, b);
  f.addColorStop(0.5, a);
  f.addColorStop(1, b);
  g.fillStyle = f;
  g.fill(p);
  g.save();
  g.clip(p);
  g.strokeStyle = kind === 'live' ? 'rgba(190,214,160,.55)' : 'rgba(80,50,26,.6)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(64, 0);
  g.lineTo(64, 256);
  g.stroke();
  g.lineWidth = 1.2;
  for (let y = 30; y < 240; y += 17) {
    g.beginPath();
    g.moveTo(64, y);
    g.lineTo(124, y - 34);
    g.moveTo(64, y);
    g.lineTo(4, y - 34);
    g.stroke();
  }
  g.restore();
  return texture(c);
}

/** Condensation: droplets that thin out toward the top of the pane. */
export function condensation() {
  const [c, g] = canvas(512);
  const rng = new Rng(77);
  for (let i = 0; i < 2600; i++) {
    const y = 512 - 512 * rng.next() ** 1.7;
    const x = rng.next() * 512;
    const r = 0.6 + rng.next() ** 4 * 5;
    const f = g.createRadialGradient(x - r * 0.3, y - r * 0.4, 0, x, y, r);
    f.addColorStop(0, 'rgba(255,255,255,.95)');
    f.addColorStop(0.45, 'rgba(225,236,240,.28)');
    f.addColorStop(0.85, 'rgba(200,220,226,.5)');
    f.addColorStop(1, 'rgba(200,220,226,0)');
    g.fillStyle = f;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  }
  const t = texture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** A soft-edged beam, bright at the top and gone before the ground. */
export function beam() {
  const [c, g] = canvas(256);
  const d = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    const v = y / 255;
    const half = 0.3 + 0.2 * v;
    for (let x = 0; x < 256; x++) {
      const u = Math.abs(x / 255 - 0.5) / half;
      const a = Math.max(0, 1 - u * u) ** 1.6 * (1 - v) ** 1.3 * Math.min(1, v * 14);
      d.data.set([255, 255, 255, 255 * a], (y * 256 + x) * 4);
    }
  }
  g.putImageData(d, 0, 0);
  return texture(c);
}

export function softDisc(inner = 0) {
  const [c, g] = canvas(128);
  const f = g.createRadialGradient(64, 64, inner * 64, 64, 64, 64);
  f.addColorStop(0, 'rgba(255,255,255,1)');
  f.addColorStop(0.4, 'rgba(255,255,255,.42)');
  f.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = f;
  g.fillRect(0, 0, 128, 128);
  return texture(c);
}

export function ringTexture() {
  const [c, g] = canvas(256);
  g.strokeStyle = '#fff';
  g.lineWidth = 10;
  g.shadowColor = '#fff';
  g.shadowBlur = 14;
  g.beginPath();
  g.arc(128, 128, 104, 0, 7);
  g.stroke();
  return texture(c);
}

/** A glyph in white on transparent, from the same outline the agents' vision is computed from. */
export function glyph(shape: ShapeName, glow = 22) {
  const [c, g] = canvas(256);
  const p = new Path2D();
  outline(shape).forEach(([x, y], i) =>
    i ? p.lineTo(128 + x * 88, 128 - y * 88) : p.moveTo(128 + x * 88, 128 - y * 88),
  );
  p.closePath();
  g.shadowColor = '#fff';
  g.shadowBlur = glow;
  if (shape === 'ring') {
    g.strokeStyle = '#fff';
    g.lineWidth = 26;
    g.stroke(p);
  } else {
    g.fillStyle = 'rgba(255,255,255,.82)';
    g.fill(p);
    g.lineWidth = 5;
    g.strokeStyle = '#fff';
    g.stroke(p);
  }
  return texture(c);
}
