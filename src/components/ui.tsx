import type { ReactNode } from 'react';
import type { SignalSpec } from '../simulation/communication/signals';
import { outline } from '../simulation/senses/shapes';

const PATHS = {
  terrarium: 'M5 21V7l3-4h8l3 4v14zM5 17c3-2 5 1 8-1s4 0 6-1M10 16c-1-3 0-5 2-6 1 2 1 4 0 6',
  individuals:
    'M12 8.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 9c-1.6 0-2.4 1.4-2.4 3.4 0 3 1 6.1 2.4 7.1 1.4-1 2.4-4.1 2.4-7.1C14.4 10.4 13.6 9 12 9zM10 11C7 9.5 4 11 3 15c3 .8 5.5 0 7-1.500M14 11c3-1.5 6 0 7 4-3 .8-5.5 0-7-1.5',
  civilization:
    'M6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM11 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 6.300l8 .9M7 7.800l3.3 8.300M17 9.300l-4.8 7',
  rosetta: 'M12 3.500l4.5 7.500h-9zM4 14.500h6v6H4zM17 20.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  experiments: 'M9 3h6M10 3v6l-5 9.500A1.7 1.7 0 0 0 6.5 21h11a1.7 1.7 0 0 0 1.5-2.500L14 9V3M7.5 15h9',
  journal:
    'M6 3.500h11a1.5 1.5 0 0 1 1.5 1.500v15.500H7A2 2 0 0 1 5 18.500V4.500M5 18.500a2 2 0 0 1 2-2h11.500M9 8h6M9 11h4',
  observatory: 'M4 20h16M5 16l4-5 4 3 6-8M19 6v3.500M19 6h-3.5',
  play: 'M8 5l11 7-11 7z',
  pause: 'M8 5v14M16 5v14',
  step: 'M6 5l9 7-9 7zM18 5v14',
  close: 'M6 6l12 12M18 6L6 18',
  hide: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 14.500a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M4 20L20 4',
  full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  sound: 'M4 10v4h3l5 4V6L7 10zM16 9c1.5 1.5 1.5 4.5 0 6M18.5 6.500c3 3 3 8 0 11',
  mute: 'M4 10v4h3l5 4V6L7 10zM16 10l5 4M21 10l-5 4',
  camera: 'M4 8h3l1.5-2.500h7L17 8h3v11H4zM12 16.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  beside: 'M4 5h16v14H4zM12 5v14',
  up: 'M6 14l6-6 6 6',
  down: 'M6 10l6 6 6-6',
};
export type IconName = keyof typeof PATHS;

export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={PATHS[name]} />
  </svg>
);

const hsl = (s: Pick<SignalSpec, 'hue' | 'sat' | 'light'>) =>
  `hsl(${s.hue} ${s.sat * 100}% ${s.light * 100}%)`;

/** A signal as it looks to a person. */
export function Glyph({ spec, size = 44 }: { spec: SignalSpec; size?: number }) {
  const points = outline(spec.shape)
    .map(([x, y]) => `${(x * 13 + 16).toFixed(1)},${(16 - y * 13).toFixed(1)}`)
    .join(' ');
  const hollow = spec.shape === 'ring';
  return (
    <svg
      className={`glyph${spec.flashes ? ` flash-${spec.flashes}` : ''}${spec.motion === 'orbit' ? ' orbit' : ''}`}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
    >
      <polygon
        points={points}
        fill={hollow ? 'none' : hsl(spec)}
        stroke={hsl(spec)}
        strokeWidth={hollow ? 4 : 1}
      />
    </svg>
  );
}

/** One of a few exclusive choices. */
export function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
  compact,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, ReactNode, string?])[];
  onChange: (v: T) => void;
  compact?: boolean;
}) {
  return (
    <div className={`choice${compact ? ' compact' : ''}`} role="radiogroup" aria-label={label}>
      {options.map(([v, text, title]) => (
        <button
          key={String(v)}
          type="button"
          role="radio"
          aria-checked={v === value}
          aria-label={title}
          title={title}
          onClick={() => onChange(v)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export const Toggle = ({
  label,
  on,
  onChange,
  hint,
}: {
  label: string;
  on: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) => (
  <label className="toggle">
    <span>
      {label}
      {hint && <small>{hint}</small>}
    </span>
    <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
  </label>
);

export const Slider = ({
  label,
  value,
  min,
  max,
  step = 1,
  show,
  onChange,
  style,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  show?: string;
  onChange: (v: number) => void;
  style?: string;
}) => (
  <label className="slider">
    <span>
      {label}
      {/* Not an output element: a label would name that and leave the slider without a name. */}
      <b>{show ?? value}</b>
    </span>
    <input
      className={style}
      type="range"
      aria-valuetext={show}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  </label>
);

export const Meter = ({ label, value, text }: { label: string; value: number; text?: string }) => (
  <div className="meter">
    <span>{label}</span>
    <i>
      <b style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </i>
    <output>{text ?? `${Math.round(value * 100)}%`}</output>
  </div>
);

export const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);

export const Block = ({
  title,
  note,
  children,
  open,
}: {
  title: string;
  note?: string;
  children: ReactNode;
  open?: boolean;
}) =>
  open === undefined ? (
    <section className="block">
      <h3>{title}</h3>
      {note && <p className="note">{note}</p>}
      {children}
    </section>
  ) : (
    <details className="block" open={open}>
      <summary>{title}</summary>
      {note && <p className="note">{note}</p>}
      {children}
    </details>
  );

export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const p3 = (p: number) => (p < 0.001 ? 'p < 0.001' : `p = ${p.toFixed(3)}`);
export const count = (n: number) => n.toLocaleString('en-GB');
export const days = (seconds: number, dayLength = 240) => `${(seconds / dayLength).toFixed(1)} days`;

/** Hand a file to the person. Embedded pages may refuse downloads, so every caller also offers a copy. */
export function download(name: string, data: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const copy = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};
