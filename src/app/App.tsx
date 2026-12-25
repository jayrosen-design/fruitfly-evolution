import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as Drag,
} from 'react';
import { Sound } from '../audio/sound';
import { Choice, count, Icon, type IconName } from '../components/ui';
import { Brain, BrainKey } from '../features/Brain';
import { CivilizationPanel } from '../features/Civilization';
import { ExperimentsPanel } from '../features/Experiments';
import { IndividualsPanel } from '../features/Individuals';
import { Actions, JournalPanel } from '../features/Journal';
import { ObservatoryPanel } from '../features/Observatory';
import { RosettaPanel } from '../features/Rosetta';
import { TerrariumPanel } from '../features/Terrarium';
import type { CameraMode, Inset } from '../rendering/camera';
import { signalName } from '../simulation/communication/signals';
import { FRUIT_KINDS, type FruitKind } from '../simulation/environment/fruit';
import { activeWorld, closeWorld, command, run, universes, useApp, view, type Section } from '../store/app';
import { SPEEDS, type Speed } from '../workers/protocol';
import { front, Viewport } from './Viewport';

const SECTIONS: [Section, string, () => React.ReactNode][] = [
  ['terrarium', 'Terrarium', TerrariumPanel],
  ['individuals', 'Individuals', IndividualsPanel],
  ['civilization', 'Civilization', CivilizationPanel],
  ['rosetta', 'Rosetta', RosettaPanel],
  ['experiments', 'Experiments', ExperimentsPanel],
  ['journal', 'Research Journal', JournalPanel],
  ['observatory', 'Observatory', ObservatoryPanel],
];
const CAMERAS: [CameraMode, string][] = [
  ['terrarium', 'Terrarium'],
  ['macro', 'Macro'],
  ['fly', 'Fly vision'],
  ['neural', 'Neural'],
  ['civilization', 'Civilization'],
  ['cinematic', 'Cinematic'],
];
const FOOD: Record<FruitKind, string> = {
  banana: 'a banana',
  strawberry: 'a strawberry',
  orange: 'an orange',
  apple: 'an apple',
  grape: 'grapes',
  drop: 'a drop of sugar',
};
const CAPTIONS: Partial<Record<CameraMode, string>> = {
  fly: 'About 4.5 degrees to a facet, as in the animal. Chemicals it can smell are shown as colour on the ground.',
  civilization: 'Brighter ground is where agents spend more time. Lines join agents that are often together.',
  cinematic: 'The camera goes wherever something is happening.',
};
const speedName = (s: Speed) => (s === 'max' ? 'Max' : `${s}x`);

function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const f = () => setOn(m.matches);
    m.addEventListener('change', f);
    f();
    return () => m.removeEventListener('change', f);
  }, [query]);
  return on;
}

function Masthead({ phone }: { phone: boolean }) {
  const world = useApp(activeWorld);
  const worlds = useApp((s) => s.worlds);
  const { stats, speed, running } = useApp();
  const st = world?.status;
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 10_000);
    return () => clearInterval(t);
  }, []);
  if (!world) return null;
  const minutes = Math.floor((Date.now() - world.opened) / 60_000);
  const asked = speed === 'max' ? Infinity : speed;
  return (
    <header className="masthead">
      <h1>Drosophila</h1>
      {worlds.length > 1 ? (
        <select
          id="world"
          aria-label="World on screen"
          value={world.id}
          onChange={(e) => view.activate(e.target.value)}
        >
          {worlds.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      ) : (
        <p className="name">{world.name}</p>
      )}
      {st && (
        <p className="reading">
          <span>{`Day ${st.day.toFixed(1)}, ${st.light > 0.35 ? 'light' : 'dark'}`}</span>
          <span>{`${count(st.population)} agents`}</span>
          <span title="Simulated time against real time, measured">
            {running
              ? `${st.rate < 10 ? st.rate.toFixed(1) : Math.round(st.rate)}x real time${asked > st.rate * 1.3 && st.rate > 0 ? ', the most this device can do' : ''}`
              : 'Paused'}
          </span>
          {!phone && <span>{`${Math.round(stats.fps)} fps`}</span>}
          {!phone && <span>{minutes < 1 ? 'Open under a minute' : `Open ${minutes} min`}</span>}
          {!phone && <span>{`Generation ${st.maxGeneration}`}</span>}
        </p>
      )}
    </header>
  );
}

function Rail({ phone }: { phone: boolean }) {
  const section = useApp((s) => s.section);
  const found = useApp((s) => activeWorld(s)?.journal.length ?? 0);
  return (
    <nav className="rail" aria-label="Sections">
      {SECTIONS.map(([id, name], i) => (
        <button
          key={id}
          type="button"
          aria-pressed={section === id}
          title={phone ? undefined : `${name} (${i + 1})`}
          onClick={() => view.section(section === id ? null : id)}
        >
          <Icon name={id as IconName} size={22} />
          <span>{id === 'journal' ? 'Journal' : name}</span>
          {id === 'journal' && found > 0 && <b>{found}</b>}
        </button>
      ))}
    </nav>
  );
}

/** Time controls, kept in reach on a phone while a panel covers the usual ones. */
function Pace() {
  const { running, speed } = useApp();
  return (
    <div className="pace">
      <button
        type="button"
        className="icon"
        aria-label={running ? 'Pause' : 'Run'}
        title={`${running ? 'Pause' : 'Run'} (Space)`}
        onClick={run.toggle}
      >
        <Icon name={running ? 'pause' : 'play'} />
      </button>
      <select
        id="speed"
        aria-label="Speed"
        value={String(speed)}
        onChange={(e) => run.speed(e.target.value === 'max' ? 'max' : (Number(e.target.value) as Speed))}
      >
        {SPEEDS.map((s) => (
          <option key={s} value={String(s)}>
            {speedName(s)}
          </option>
        ))}
      </select>
    </div>
  );
}

function Transport({ phone }: { phone: boolean }) {
  const { running, speed, camera, settings } = useApp();
  return (
    <div className="transport" role="toolbar" aria-label="Time and camera">
      {phone ? (
        <Pace />
      ) : (
        <button
          type="button"
          className="icon"
          aria-label={running ? 'Pause' : 'Run'}
          title={`${running ? 'Pause' : 'Run'} (Space)`}
          onClick={run.toggle}
        >
          <Icon name={running ? 'pause' : 'play'} />
        </button>
      )}
      <button
        type="button"
        className="icon"
        aria-label="Advance one step of a tenth of a second"
        title="One step (N)"
        onClick={run.step}
      >
        <Icon name="step" />
      </button>
      {!phone && (
        <Choice
          compact
          label="Speed"
          value={speed}
          options={SPEEDS.map((s) => [s, speedName(s)] as const)}
          onChange={run.speed}
        />
      )}
      <i className="rule" />
      {phone ? (
        <select
          id="camera"
          aria-label="Camera"
          value={camera}
          onChange={(e) => view.camera(e.target.value as CameraMode)}
        >
          {CAMERAS.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      ) : (
        <Choice compact label="Camera" value={camera} options={CAMERAS} onChange={view.camera} />
      )}
      <i className="rule" />
      <button
        type="button"
        className="icon"
        aria-pressed={!settings.muted}
        aria-label={settings.muted ? 'Turn sound on' : 'Turn sound off'}
        title="Sound (M)"
        onClick={() => view.settings({ muted: !settings.muted })}
      >
        <Icon name={settings.muted ? 'mute' : 'sound'} />
      </button>
      {!phone && (
        <button
          type="button"
          className="icon"
          aria-label="Full screen"
          title="Full screen (F)"
          onClick={fullscreen}
        >
          <Icon name="full" />
        </button>
      )}
      <button
        type="button"
        className="icon"
        aria-label="Hide the interface"
        title="Hide the interface (H)"
        onClick={() => useApp.setState({ hidden: true })}
      >
        <Icon name="hide" />
      </button>
    </div>
  );
}

function fullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen();
  else
    document.documentElement
      .requestFullscreen?.()
      .catch(() => useApp.setState({ notice: 'This page is not allowed to go full screen here.' }));
}

function Panel({ phone, size, setSize }: { phone: boolean; size: number; setSize: (v: number) => void }) {
  const section = useApp((s) => s.section);
  const dock = useApp((s) => s.settings.dock);
  const body = useRef<HTMLDivElement>(null);
  const from = useRef<[number, number] | null>(null);
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [section]);
  const found = SECTIONS.find(([id]) => id === section);
  if (!found) return null;
  const [, name, Body] = found;
  const limits = phone ? [140, window.innerHeight * 0.86] : [320, Math.min(760, window.innerWidth * 0.6)];
  const place = (v: number) => setSize(Math.max(limits[0], Math.min(limits[1], v)));
  const drag = {
    onPointerDown: (e: Drag) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      from.current = [phone ? e.clientY : e.clientX, size];
    },
    onPointerMove: (e: Drag) => {
      if (!from.current) return;
      const d = from.current[0] - (phone ? e.clientY : e.clientX);
      place(from.current[1] + (!phone && dock === 'left' ? -d : d));
    },
    onPointerUp: () => {
      from.current = null;
      if (phone && size < 190) {
        setSize(Math.round(window.innerHeight * 0.46));
        view.section(null);
      }
    },
  };
  return (
    <aside className="panel" aria-label={name}>
      <div
        className="grip"
        role="separator"
        tabIndex={0}
        aria-label="Resize the panel"
        aria-orientation={phone ? 'horizontal' : 'vertical'}
        aria-valuenow={Math.round(size)}
        aria-valuemin={Math.round(limits[0])}
        aria-valuemax={Math.round(limits[1])}
        {...drag}
        onKeyDown={(e) => {
          const grow = phone ? 'ArrowUp' : dock === 'left' ? 'ArrowRight' : 'ArrowLeft';
          const shrink = phone ? 'ArrowDown' : dock === 'left' ? 'ArrowLeft' : 'ArrowRight';
          if (e.key !== grow && e.key !== shrink) return;
          e.preventDefault();
          e.stopPropagation();
          place(size + (e.key === grow ? 32 : -32));
        }}
      />
      <header>
        <h2>{name}</h2>
        {phone && <Pace />}
        {phone && (
          <button
            type="button"
            className="icon"
            aria-label={size > window.innerHeight * 0.6 ? 'Make the panel shorter' : 'Make the panel taller'}
            onClick={() =>
              place(size > window.innerHeight * 0.6 ? window.innerHeight * 0.46 : window.innerHeight * 0.86)
            }
          >
            <Icon name={size > window.innerHeight * 0.6 ? 'down' : 'up'} />
          </button>
        )}
        <button
          type="button"
          className="icon"
          aria-label="Close the panel"
          onClick={() => view.section(null)}
        >
          <Icon name="close" />
        </button>
      </header>
      <div className="body" ref={body}>
        <Body />
      </div>
    </aside>
  );
}

/** Found by the discovery engine. It stays until dismissed, and everything in it is also in the journal. */
function Toast() {
  const toast = useApp((s) => s.toast);
  const show = useCallback((el: HTMLElement | null) => {
    if (el && 'popover' in el && !el.matches(':popover-open')) el.showPopover();
  }, []);
  const title = toast?.discovery.title;
  return (
    <div role="region" aria-label="Notifications">
      <p className="hush" aria-live="polite">
        {title ? `Discovery: ${title}. Actions available.` : ''}
      </p>
      {toast && (
        <article key={toast.discovery.number} ref={show} popover="manual" className="toast">
          <button
            type="button"
            className="icon"
            aria-label="Dismiss"
            onClick={() => useApp.setState({ toast: null })}
          >
            <Icon name="close" />
          </button>
          <small>{`Discovery ${String(toast.discovery.number).padStart(3, '0')}`}</small>
          <h2>{toast.discovery.title}</h2>
          <p className="note">{`Generation ${toast.discovery.generation}, population ${count(toast.discovery.population)}`}</p>
          <p>{toast.discovery.summary}</p>
          <Actions d={toast.discovery} world={toast.world} />
        </article>
      )}
    </div>
  );
}

function GroundMenu({ x, z, at, close }: { x: number; z: number; at: [number, number]; close: () => void }) {
  const spec = useApp((s) => s.spec);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('button')?.focus();
    const away = (e: Event) => ref.current?.contains(e.target as Node) || close();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key);
    };
  }, [close]);
  const go = (f: () => void) => () => {
    f();
    close();
  };
  return (
    <div
      ref={ref}
      className="menu"
      role="menu"
      aria-label="At this place"
      style={{
        left: Math.max(8, Math.min(window.innerWidth - 228, at[0] - 110)),
        top: Math.max(8, Math.min(window.innerHeight - 330, at[1] - 40)),
      }}
    >
      <button
        type="button"
        role="menuitem"
        onClick={go(() => command({ do: 'signal', spec, x, z, seconds: 25 }))}
      >
        {`Project ${signalName(spec).toLowerCase()}`}
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={go(
          () => (
            command({ do: 'signal', spec, x, z, seconds: 25 }),
            command({ do: 'fruit', kind: 'drop', x: x + 0.7, z, mass: 5 })
          ),
        )}
      >
        Project it with food
      </button>
      <button type="button" role="menuitem" onClick={go(() => command({ do: 'pulse', pulses: 2, x, z }))}>
        Send two pulses
      </button>
      <div>
        {FRUIT_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            role="menuitem"
            aria-label={`Place ${kind === 'drop' ? 'a sugar drop' : kind}`}
            title={kind === 'drop' ? 'Sugar drop' : kind}
            onClick={go(() => command({ do: 'fruit', kind, x, z }))}
          >
            <i className={`dot ${kind}`} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Width of the plate for one agent, as in the style sheet. */
const NEURAL_WIDTH = 500;
const neuralHeight = (phone: boolean) =>
  phone ? Math.min(330, window.innerHeight * 0.4) : Math.min(440, window.innerHeight * 0.5);

function Neural({ phone }: { phone: boolean }) {
  const { selected, compared, details, settings } = useApp();
  const d = details.get(selected);
  if (!selected) return null;
  const other = details.get(compared);
  const h = neuralHeight(phone);
  return (
    <section
      className="neural"
      aria-label="Live controller activity"
      data-dock={settings.dock}
      data-pair={!!other?.alive && !phone}
    >
      {d?.alive ? (
        <>
          <div>
            <h2>{`Agent ${count(selected)}, ${count(d.meals)} meals`}</h2>
            <Brain id={selected} height={h} />
          </div>
          {other?.alive && !phone && (
            <div>
              <h2>{`Agent ${count(compared)}, ${count(other.meals)} meals`}</h2>
              <Brain id={compared} height={h} />
            </div>
          )}
          <BrainKey />
        </>
      ) : (
        <p>This agent has died. Choose another in the terrarium or in Individuals.</p>
      )}
    </section>
  );
}

const KEYS: [string, string][] = [
  ['Space', 'Run or pause'],
  ['N', 'Advance one step'],
  ['[ and ]', 'Slower, faster'],
  ['1 to 7', 'Open a section'],
  ['C', 'Next camera'],
  ['Arrow keys', 'Orbit'],
  ['+ and -', 'Zoom'],
  ['H', 'Hide or show the interface'],
  ['F', 'Full screen'],
  ['M', 'Sound'],
  ['Escape', 'Put down the tool, then close the panel'],
  ['?', 'This list'],
];

function useKeys(help: React.RefObject<HTMLDialogElement | null>): void {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const s = useApp.getState();
      const i = SPEEDS.indexOf(s.speed);
      const { stage } = front;
      const acts: Record<string, () => void> = {
        ' ': run.toggle,
        n: run.step,
        '[': () => run.speed(SPEEDS[Math.max(0, i - 1)]),
        ']': () => run.speed(SPEEDS[Math.min(SPEEDS.length - 1, i + 1)]),
        c: () => view.camera(CAMERAS[(CAMERAS.findIndex(([id]) => id === s.camera) + 1) % CAMERAS.length][0]),
        h: () => useApp.setState({ hidden: !s.hidden }),
        f: fullscreen,
        m: () => view.settings({ muted: !s.settings.muted }),
        '?': () => help.current?.showModal(),
        Escape: () => {
          if (s.hidden) useApp.setState({ hidden: false });
          else if (s.tool.kind !== 'look') useApp.setState({ tool: { kind: 'look' } });
          else if (s.section) view.section(null);
          else view.select(0);
        },
        ArrowLeft: () => stage?.nudge('left'),
        ArrowRight: () => stage?.nudge('right'),
        ArrowUp: () => stage?.nudge('up'),
        ArrowDown: () => stage?.nudge('down'),
        '+': () => stage?.nudge('in'),
        '=': () => stage?.nudge('in'),
        '-': () => stage?.nudge('out'),
      };
      const n = Number(e.key);
      const act =
        n >= 1 && n <= 7
          ? () => view.section(s.section === SECTIONS[n - 1][0] ? null : SECTIONS[n - 1][0])
          : acts[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!act) return;
      // Leave keys alone where a control already uses them.
      if (
        (e.key === ' ' && /^(BUTTON|SUMMARY)$/.test(t.tagName)) ||
        (e.key.startsWith('Arrow') && t.closest('.panel, .choice'))
      )
        return;
      e.preventDefault();
      act();
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [help]);
}

function useSound(): void {
  const muted = useApp((s) => s.settings.muted);
  const sound = useRef<Sound | null>(null);
  useEffect(() => {
    if (muted) return undefined;
    const start = () => {
      sound.current ??= new Sound(() => {
        const s = useApp.getState();
        return {
          universe: universes.get(s.active),
          stage: front.stage,
          raining: !!activeWorld(s)?.status?.disturbances.some((d) => d.kind === 'rain'),
          detail: s.details.get(s.selected),
          settings: s.settings,
          running: s.running,
        };
      });
      sound.current.resume();
    };
    if (navigator.userActivation?.hasBeenActive ?? false) start();
    else {
      window.addEventListener('pointerdown', start, { once: true });
      window.addEventListener('keydown', start, { once: true });
    }
    return () => {
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
    };
  }, [muted]);
}

const SEEN = 'drosophila.welcomed';
const welcomed = () => {
  try {
    return !!localStorage.getItem(SEEN);
  } catch {
    return false;
  }
};

function Welcome() {
  const [open, setOpen] = useState(() => !welcomed());
  const section = useApp((s) => s.section);
  const close = useCallback(() => {
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      // Shown again next time.
    }
    setOpen(false);
  }, []);
  // Whoever opens a section by another way has found their own way in.
  useEffect(() => {
    if (section) close();
  }, [section, close]);
  if (!open) return null;
  return (
    <section className="welcome" aria-label="Introduction">
      <h2>They do not know you are here.</h2>
      <p>
        These agents smell, see, eat, sleep, breed and learn by themselves. You cannot steer them. You can
        feed them, change their world, and show them lights that mean nothing until something makes them mean
        something.
      </p>
      <div className="row">
        <button type="button" className="primary" onClick={() => view.section('rosetta')}>
          Teach them a light
        </button>
        <button type="button" onClick={close}>
          Just watch
        </button>
      </div>
    </section>
  );
}

export function App() {
  const s = useApp();
  const phone = useMedia('(max-width: 700px)');
  const short = useMedia('(max-height: 500px)');
  const help = useRef<HTMLDialogElement>(null);
  const [width, setWidth] = useState(400);
  const [height, setHeight] = useState(() => Math.round(window.innerHeight * 0.46));
  const [menu, setMenu] = useState<{ x: number; z: number; at: [number, number] } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  useKeys(help);
  useSound();
  const world = activeWorld(s);
  const other = phone ? undefined : s.worlds.find((w) => w.id === s.beside);
  const open = !!s.section && !s.hidden;
  const rail = s.hidden ? 0 : short ? 56 : 84;
  const covered = open ? width : 0;
  const neural = s.camera === 'neural' && !!s.selected;
  // The full time bar is about 890 pixels wide. Menus take its place when a panel leaves less than that.
  const roomy = useMedia(`(min-width: ${rail + covered + 910}px)`);
  const inset = useMemo((): Inset => {
    if (s.hidden) return { left: 0, right: 0, top: 0, bottom: 0 };
    if (phone)
      return {
        left: 0,
        right: 0,
        top: 70,
        bottom:
          62 +
          (open ? Math.min(height, window.innerHeight * 0.55) : 56) +
          (neural && !open ? neuralHeight(true) + 100 : 0),
      };
    const side = rail + covered;
    const plate = neural && !s.compared ? NEURAL_WIDTH + 20 : 0;
    const [near, far] = [plate, side];
    return {
      left: s.settings.dock === 'left' ? far : near,
      right: s.settings.dock === 'left' ? near : far,
      top: short ? 0 : 40,
      bottom: (short ? 0 : 60) + (neural && s.compared ? neuralHeight(false) + 90 : 0),
    };
  }, [s.hidden, phone, open, height, rail, covered, s.settings.dock, short, neural, s.compared]);
  const halved = useMemo((): Inset => ({ left: 0, right: 0, top: inset.top, bottom: inset.bottom }), [inset]);
  const split = other && { [s.settings.dock === 'left' ? 'paddingLeft' : 'paddingRight']: rail + covered };
  const caption = CAPTIONS[s.camera];
  return (
    <div
      className="app"
      data-hidden={s.hidden}
      data-dock={s.settings.dock}
      data-open={open}
      data-phone={phone}
      data-short={short}
      style={{ '--panel': `${phone ? height : width}px`, '--rail': `${rail}px` } as CSSProperties}
    >
      <main className="views" style={split}>
        {world && (
          <Viewport key={world.id} world={world} main inset={other ? halved : inset} onMenu={setMenu} />
        )}
        {other && (
          <div className="beside">
            <Viewport key={other.id} world={other} main={false} inset={halved} onMenu={setMenu} />
            <p>
              <strong>{other.name}</strong>
              {other.status && `Day ${other.status.day.toFixed(1)}, ${count(other.status.population)} agents`}
              <button type="button" onClick={() => view.activate(other.id)}>
                Switch to this world
              </button>
            </p>
          </div>
        )}
        {(!world || !world.ready) && <p className="opening">Opening the terrarium</p>}
      </main>
      {s.hidden ? (
        <button type="button" className="unhide" onClick={() => useApp.setState({ hidden: false })}>
          Show the interface
        </button>
      ) : (
        <>
          <Masthead phone={phone || short} />
          {s.camera === 'neural' && <Neural phone={phone} />}
          <Panel phone={phone} size={phone ? height : width} setSize={phone ? setHeight : setWidth} />
          <Transport phone={phone || short || !roomy} />
          <Rail phone={phone} />
          {caption && !phone && !open && <p className="caption">{caption}</p>}
          {s.tool.kind !== 'look' && (
            <p className="holding">
              {
                {
                  fruit: `Tap the ground to place ${s.tool.kind === 'fruit' ? FOOD[s.tool.fruit] : ''}`,
                  signal: 'Tap the ground to project your signal',
                  pair: 'Tap the ground to project your signal with food',
                  pulse: 'Tap the ground to send a vibration',
                }[s.tool.kind]
              }
              <button type="button" onClick={() => useApp.setState({ tool: { kind: 'look' } })}>
                Done
              </button>
            </p>
          )}
          {world?.replay && (
            <p className="holding">
              {`Replay: ${world.replay.title}. The recorded moments are being computed again from a snapshot.`}
              <button type="button" onClick={() => closeWorld(world.id)}>
                Leave
              </button>
            </p>
          )}
          <Welcome />
        </>
      )}
      {menu && <GroundMenu {...menu} close={closeMenu} />}
      {s.progress && (
        <div className="catching" role="status">
          <p>Catching up with the time you were away. The terrarium was paused while it was closed.</p>
          <progress value={s.progress.done} max={s.progress.total} />
        </div>
      )}
      <Toast />
      <p className="notice" role="status" data-on={!!s.notice}>
        {s.notice}
      </p>
      <dialog ref={help} aria-labelledby="keys">
        <h2 id="keys">Keyboard</h2>
        <dl>
          {KEYS.map(([k, what]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
        <p className="note">
          Drag to orbit, hold Shift to move, scroll or pinch to zoom. Press and hold the ground for actions at
          that place.
        </p>
        <form method="dialog">
          <button type="submit">Close</button>
        </form>
      </dialog>
    </div>
  );
}
