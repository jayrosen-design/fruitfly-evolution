import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/** Checked with the palette validator against the panel colour: lightness, chroma, contrast and colour-blind separation. */
export const SERIES = ['#c98a2b', '#2b9cc7', '#5c9a35', '#a778d6'] as const;

export function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const o = new ResizeObserver(() => setW(Math.max(200, el.clientWidth)));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, w];
}

export interface Series {
  name: string;
  points: [number, number][];
}

const nice = (v: number) => {
  if (v <= 0) return 1;
  const e = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((k) => k * e).find((k) => k >= v)!;
};
const short = (v: number) =>
  Math.abs(v) >= 10_000
    ? `${(v / 1000).toFixed(0)}K`
    : Math.abs(v) >= 100 || Number.isInteger(v)
      ? Math.round(v).toLocaleString('en-GB')
      : v.toFixed(v < 0.1 ? 3 : 2);

/** Lines over simulated days, with a crosshair that reads every series at once. */
export function LineChart({
  title,
  series,
  height = 130,
  format = short,
  area,
  note,
}: {
  title: string;
  series: Series[];
  height?: number;
  format?: (v: number) => string;
  area?: boolean;
  note?: ReactNode;
}) {
  const [ref, width] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const id = useId();
  const live = series.filter((s) => s.points.length > 1);
  const all = live.flatMap((s) => s.points);
  const [L, R, T, B] = [38, 10, 8, 20];
  const x0 = Math.min(...all.map((p) => p[0]));
  const x1 = Math.max(...all.map((p) => p[0]), x0 + 0.1);
  const top = nice(Math.max(...all.map((p) => p[1]), 1e-9));
  const X = (v: number) => L + ((v - x0) / (x1 - x0)) * (width - L - R);
  const Y = (v: number) => T + (1 - v / top) * (height - T - B);
  const near = (s: Series, x: number) =>
    s.points.reduce((b, p) => (Math.abs(p[0] - x) < Math.abs(b[0] - x) ? p : b));
  const thin = (pts: [number, number][]) => {
    const step = Math.max(1, Math.floor(pts.length / width));
    return pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  };
  return (
    <figure className="chart" ref={ref}>
      <figcaption id={id}>
        <strong>{title}</strong>
        {live.length > 1 && (
          <span className="legend">
            {live.map((s) => (
              <span key={s.name}>
                <i style={{ background: SERIES[series.indexOf(s) % 4] }} />
                {s.name}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      {live.length === 0 ? (
        <p className="empty">Nothing measured yet. The first sample comes after ten simulated seconds.</p>
      ) : (
        <div className="plot">
          <svg
            width={width}
            height={height}
            role="img"
            aria-labelledby={id}
            onPointerMove={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setAt(x0 + ((e.clientX - r.left - L) / (width - L - R)) * (x1 - x0));
            }}
            onPointerLeave={() => setAt(null)}
          >
            {[0, 0.5, 1].map((k) => (
              <g key={k}>
                <line className="grid" x1={L} x2={width - R} y1={Y(top * k)} y2={Y(top * k)} />
                <text className="tick" x={L - 6} y={Y(top * k) + 4} textAnchor="end">
                  {format(top * k)}
                </text>
              </g>
            ))}
            <text className="tick" x={L} y={height - 4}>{`day ${x0.toFixed(1)}`}</text>
            <text
              className="tick"
              x={width - R}
              y={height - 4}
              textAnchor="end"
            >{`day ${x1.toFixed(1)}`}</text>
            {live.map((s) => {
              const c = SERIES[series.indexOf(s) % 4];
              const pts = thin(s.points).map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`);
              return (
                <g key={s.name}>
                  {area && live.length === 1 && (
                    <path
                      d={`M${pts[0].split(',')[0]},${Y(0)}L${pts.join('L')}L${pts.at(-1)!.split(',')[0]},${Y(0)}Z`}
                      fill={c}
                      opacity={0.12}
                    />
                  )}
                  <polyline
                    points={pts.join(' ')}
                    fill="none"
                    stroke={c}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
            {at !== null && at >= x0 && at <= x1 && (
              <g>
                <line
                  className="cross"
                  x1={X(near(live[0], at)[0])}
                  x2={X(near(live[0], at)[0])}
                  y1={T}
                  y2={height - B}
                />
                {live.map((s) => {
                  const p = near(s, at);
                  return (
                    <circle
                      key={s.name}
                      cx={X(p[0])}
                      cy={Y(p[1])}
                      r={4}
                      fill={SERIES[series.indexOf(s) % 4]}
                      stroke="#15171b"
                      strokeWidth={2}
                    />
                  );
                })}
              </g>
            )}
          </svg>
          {at !== null && at >= x0 && at <= x1 && (
            <div className="tip" style={{ left: Math.min(width - 150, Math.max(0, X(at) + 10)) }}>
              <b>{`Day ${near(live[0], at)[0].toFixed(2)}`}</b>
              {live.map((s) => (
                <span key={s.name}>
                  <i style={{ background: SERIES[series.indexOf(s) % 4] }} />
                  {`${s.name} ${format(near(s, at)[1])}`}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {note && <p className="note">{note}</p>}
    </figure>
  );
}

/** Two conditions, one line for each seed. The unit of replication is what is drawn. */
export function Paired({
  a,
  b,
  rows,
  unit,
}: {
  a: string;
  b: string;
  rows: { seed: number; a: number; b: number }[];
  unit: string;
}) {
  const [ref, width] = useWidth();
  const height = 190;
  const values = rows.flatMap((r) => [r.a, r.b]);
  const hi = Math.max(...values, 0.0001);
  const lo = Math.min(0, ...values);
  const Y = (v: number) => 14 + (1 - (v - lo) / (hi - lo)) * (height - 44);
  const [xa, xb] = [width * 0.34, width * 0.76];
  const mean = (k: 'a' | 'b') => rows.reduce((s, r) => s + r[k], 0) / rows.length;
  return (
    <figure className="chart" ref={ref}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`${a}: mean ${mean('a').toFixed(3)}. ${b}: mean ${mean('b').toFixed(3)}. ${rows.length} worlds.`}
      >
        <line className="grid" x1={36} x2={width - 8} y1={Y(0)} y2={Y(0)} />
        <text className="tick" x={30} y={Y(0) + 4} textAnchor="end">
          0
        </text>
        <text className="tick" x={30} y={Y(hi) + 4} textAnchor="end">
          {short(hi)}
        </text>
        {rows.map((r) => (
          <g key={r.seed}>
            <line x1={xa} y1={Y(r.a)} x2={xb} y2={Y(r.b)} stroke="#ece6d6" strokeOpacity={0.18} />
            <circle cx={xa} cy={Y(r.a)} r={4.5} fill={SERIES[0]} stroke="#15171b" strokeWidth={1.5}>
              <title>{`Seed ${r.seed}: ${r.a.toFixed(3)}`}</title>
            </circle>
            <circle cx={xb} cy={Y(r.b)} r={4.5} fill={SERIES[1]} stroke="#15171b" strokeWidth={1.5}>
              <title>{`Seed ${r.seed}: ${r.b.toFixed(3)}`}</title>
            </circle>
          </g>
        ))}
        {(['a', 'b'] as const).map((k, i) => (
          <g key={k}>
            <line
              x1={(i ? xb : xa) - 20}
              x2={(i ? xb : xa) + 20}
              y1={Y(mean(k))}
              y2={Y(mean(k))}
              stroke="#ece6d6"
              strokeWidth={2}
            />
            <text
              className="value"
              x={(i ? xb : xa) + (i ? 26 : -26)}
              y={Y(mean(k)) + 4}
              textAnchor={i ? 'start' : 'end'}
            >
              {short(mean(k))}
            </text>
            <text className="label" x={i ? xb : xa} y={height - 6} textAnchor="middle">
              {i ? b : a}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="note">{`Each line is one world. Bars mark means. ${unit}.`}</figcaption>
    </figure>
  );
}

/** Horizontal bars, optionally with a second value to compare against. */
export function Bars({
  rows,
  format = pctOf,
  max,
}: {
  rows: { name: ReactNode; key: string; value: number; versus?: number; title?: string }[];
  format?: (v: number) => string;
  max?: number;
}) {
  const top = max ?? Math.max(1e-9, ...rows.flatMap((r) => [r.value, r.versus ?? 0]));
  return (
    <div className="bars">
      {rows.map((r) => (
        <div key={r.key} title={r.title}>
          <span>{r.name}</span>
          <i>
            <b style={{ width: `${(100 * r.value) / top}%`, background: SERIES[0] }} />
            {r.versus !== undefined && (
              <b style={{ width: `${(100 * r.versus) / top}%`, background: SERIES[1] }} />
            )}
          </i>
          <output>{format(r.value)}</output>
        </div>
      ))}
    </div>
  );
}
const pctOf = (v: number) => `${Math.round(v * 100)}%`;

export interface Node {
  id: number;
  group?: number;
  size?: number;
}

/** Force-directed network on a canvas. Positions settle gently and persist while the data change. */
export function Network({
  nodes,
  edges,
  onPick,
  selected,
  label,
}: {
  nodes: Node[];
  edges: { a: number; b: number; w: number }[];
  onPick: (id: number) => void;
  selected: number;
  label: string;
}) {
  const [ref, width] = useWidth();
  const canvas = useRef<HTMLCanvasElement>(null);
  const place = useRef(new Map<number, { x: number; y: number; vx: number; vy: number }>());
  const data = useRef({ nodes, edges, selected });
  data.current = { nodes, edges, selected };
  const height = 250;
  useEffect(() => {
    const c = canvas.current!;
    const g = c.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = width * dpr;
    c.height = height * dpr;
    g.scale(dpr, dpr);
    let frame = 0;
    let n = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      if (n++ % 2) return;
      const { nodes: ns, edges: es, selected: sel } = data.current;
      const at = place.current;
      const known = new Set(ns.map((q) => q.id));
      at.forEach((_, id) => known.has(id) || at.delete(id));
      ns.forEach(
        (q, i) =>
          at.has(q.id) ||
          at.set(q.id, {
            x: width / 2 + Math.cos(i * 2.4) * (20 + i),
            y: height / 2 + Math.sin(i * 2.4) * (10 + i * 0.6),
            vx: 0,
            vy: 0,
          }),
      );
      const list = ns.map((q) => at.get(q.id)!);
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        p.vx += (width / 2 - p.x) * 0.0016;
        p.vy += (height / 2 - p.y) * 0.003;
        for (let j = i + 1; j < list.length; j++) {
          const q = list[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const d = dx * dx + dy * dy + 12;
          if (d > 9000) continue;
          const f = 26 / d;
          p.vx += dx * f * 0.4;
          p.vy += dy * f * 0.4;
          q.vx -= dx * f * 0.4;
          q.vy -= dy * f * 0.4;
        }
      }
      es.forEach((e) => {
        const p = at.get(e.a);
        const q = at.get(e.b);
        if (!p || !q) return;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy) + 0.1;
        const f = (d - 34) * 0.0035 * (0.4 + e.w);
        p.vx += (dx / d) * f * 10;
        p.vy += (dy / d) * f * 10;
        q.vx -= (dx / d) * f * 10;
        q.vy -= (dy / d) * f * 10;
      });
      g.clearRect(0, 0, width, height);
      list.forEach((p) => {
        p.vx *= 0.8;
        p.vy *= 0.8;
        p.x = Math.max(8, Math.min(width - 8, p.x + Math.max(-4, Math.min(4, p.vx))));
        p.y = Math.max(8, Math.min(height - 8, p.y + Math.max(-4, Math.min(4, p.vy))));
      });
      es.forEach((e) => {
        const p = at.get(e.a);
        const q = at.get(e.b);
        if (!p || !q) return;
        g.strokeStyle = `rgba(236,230,214,${0.08 + 0.4 * e.w})`;
        g.lineWidth = 0.6 + e.w;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(q.x, q.y);
        g.stroke();
      });
      ns.forEach((q, i) => {
        g.fillStyle = q.group === 1 ? SERIES[1] : SERIES[0];
        g.beginPath();
        g.arc(list[i].x, list[i].y, 3 + (q.size ?? 0) * 4, 0, 7);
        g.fill();
        if (q.id !== sel) return;
        g.strokeStyle = '#ece6d6';
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(list[i].x, list[i].y, 8 + (q.size ?? 0) * 4, 0, 7);
        g.stroke();
      });
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [width]);
  return (
    <div ref={ref} className="network">
      <canvas
        ref={canvas}
        style={{ width, height }}
        role="img"
        aria-label={label}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          let best = 0;
          let near = 18;
          place.current.forEach((p, id) => {
            const d = Math.hypot(p.x - e.clientX + r.left, p.y - e.clientY + r.top);
            if (d < near) [near, best] = [d, id];
          });
          if (best) onPick(best);
        }}
      />
    </div>
  );
}

/** A plan of the floor, darkest where agents have spent least time. */
export function HeatMap({
  data,
  size,
  label,
}: {
  data: Float32Array;
  size: [number, number];
  label: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!;
    [c.width, c.height] = size;
    const g = c.getContext('2d')!;
    const img = g.createImageData(...size);
    const top = Math.max(1, ...data);
    data.forEach((v, k) => {
      const t = Math.sqrt(v / top);
      // One hue, dark to light.
      img.data.set([22 + 212 * t, 23 + 162 * t ** 1.25, 26 + 92 * t ** 1.7, 255], k * 4);
    });
    g.putImageData(img, 0, 0);
  }, [data, size]);
  return (
    <canvas
      ref={canvas}
      className="heat"
      style={{ aspectRatio: `${size[0]} / ${size[1]}` }}
      role="img"
      aria-label={label}
    />
  );
}
