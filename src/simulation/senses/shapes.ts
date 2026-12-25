/**
 * The controllers never receive a shape's name. They receive the strength of the 2- to 5-fold symmetry in its
 * outline, measured from the outline itself, blurred by how large it looks from where the agent stands.
 */
export const SHAPES = ['circle', 'triangle', 'square', 'star', 'cross', 'bar', 'ring'] as const;
export type ShapeName = (typeof SHAPES)[number];

/** Outline of each shape as [x, y] points inside the unit circle. The renderer draws these same points. */
export function outline(shape: ShapeName): [number, number][] {
  const at = (r: number, deg: number): [number, number] => [
    r * Math.cos((deg * Math.PI) / 180),
    r * Math.sin((deg * Math.PI) / 180),
  ];
  const w = 0.32;
  switch (shape) {
    case 'triangle':
      return [90, 210, 330].map((d) => at(1, d));
    case 'square':
      return [45, 135, 225, 315].map((d) => at(1, d));
    case 'star':
      return Array.from({ length: 10 }, (_, i) => at(i % 2 ? 0.42 : 1, 90 + i * 36));
    case 'cross':
      return [
        [w, w],
        [w, 1],
        [-w, 1],
        [-w, w],
        [-1, w],
        [-1, -w],
        [-w, -w],
        [-w, -1],
        [w, -1],
        [w, -w],
        [1, -w],
        [1, w],
      ];
    case 'bar':
      return [
        [1, 0.28],
        [-1, 0.28],
        [-1, -0.28],
        [1, -0.28],
      ];
    default:
      return Array.from({ length: 48 }, (_, i) => at(1, i * 7.5));
  }
}

/** Distance from the centre to the outline in direction `a`. */
function radius(points: [number, number][], a: number): number {
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let best = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    const ex = x2 - x1;
    const ey = y2 - y1;
    const det = ex * dy - ey * dx;
    if (Math.abs(det) < 1e-9) continue;
    const t = (ex * y1 - ey * x1) / det;
    const s = (dx * y1 - dy * x1) / det;
    if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.max(best, t);
  }
  return best;
}

/** [2-fold, 3-fold, 4-fold, 5-fold, hollow] for each shape, in the order of SHAPES. */
export const SHAPE_HARMONICS: readonly number[][] = SHAPES.map((shape) => {
  const n = 120;
  const pts = outline(shape);
  const r = Array.from({ length: n }, (_, i) => radius(pts, (2 * Math.PI * i) / n));
  const mean = r.reduce((s, v) => s + v, 0) / n;
  const amp = (k: number) => {
    let c = 0;
    let s = 0;
    r.forEach((v, i) => {
      c += v * Math.cos((2 * Math.PI * k * i) / n);
      s += v * Math.sin((2 * Math.PI * k * i) / n);
    });
    return Math.min(1, ((2 * Math.hypot(c, s)) / n / mean) * 3);
  };
  return [amp(2), amp(3), amp(4), amp(5), shape === 'ring' ? 1 : 0];
});
