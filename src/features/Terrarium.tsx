import { useRef, useState } from 'react';
import { Block, Choice, count, download, Slider, Toggle } from '../components/ui';
import { roomFor } from '../simulation/config';
import { FRUIT_KINDS, type FruitKind } from '../simulation/environment/fruit';
import type { Command, Disturbance } from '../simulation/world';
import {
  activeWorld,
  autosave,
  branch,
  CATCH_UP_LIMIT,
  closeWorld,
  command,
  createWorld,
  importSave,
  notify,
  openSave,
  removeSave,
  rename,
  snapshot,
  universes,
  useApp,
  view,
  type Settings,
} from '../store/app';

const FRUIT_NAMES: Record<FruitKind, string> = {
  banana: 'Banana',
  strawberry: 'Strawberry',
  orange: 'Orange',
  apple: 'Apple',
  grape: 'Grapes',
  drop: 'Sugar drop',
};
const WEATHER: [Disturbance, string, string][] = [
  ['rain', 'Rain', 'Dims the light for a third of a day'],
  ['bloom', 'Bloom', 'Twice the fruit for two days'],
  ['drought', 'Drought', 'A quarter of the fruit for two days'],
  ['heat', 'Heat', 'Raises metabolism for two days'],
  ['cold', 'Cold', 'Lowers metabolism for two days'],
  ['tap', 'Tap the glass', 'Startles every agent once'],
];

const CHANGES: { id: string; label: string; note: string; set: Command[] }[] = [
  {
    id: 'twin',
    label: 'left alone',
    note: 'Nothing is changed and any lesson stops. Keep teaching one world and leave this one be.',
    set: [],
  },
  {
    id: 'comm',
    label: 'no agent signals',
    note: 'Agents can no longer produce or sense signals.',
    set: [{ do: 'set', key: 'communication', value: false }],
  },
  {
    id: 'social',
    label: 'no social learning',
    note: 'Watching others feed teaches nothing, and signals are not copied.',
    set: [{ do: 'set', key: 'socialLearning', value: false }],
  },
  {
    id: 'learn',
    label: 'no learning',
    note: 'Memories stop forming. Inherited behaviour is untouched.',
    set: [{ do: 'set', key: 'learning', value: false }],
  },
  {
    id: 'short',
    label: 'quarter memory',
    note: 'Every memory fades four times as fast.',
    set: [{ do: 'tune', key: 'memorySpan', value: 0.25 }],
  },
  {
    id: 'long',
    label: 'fourfold memory',
    note: 'Every memory lasts four times as long.',
    set: [{ do: 'tune', key: 'memorySpan', value: 4 }],
  },
  {
    id: 'poor',
    label: 'half the food',
    note: 'Fruit supply is halved.',
    set: [{ do: 'tune', key: 'foodPerDay', value: 95 }],
  },
];

const ago = (t: number) => {
  const m = (Date.now() - t) / 60_000;
  return m < 1
    ? 'just now'
    : m < 60
      ? `${Math.round(m)} min ago`
      : m < 1440
        ? `${Math.round(m / 60)} h ago`
        : `${Math.round(m / 1440)} d ago`;
};

function NewTerrarium() {
  const [name, setName] = useState('');
  const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 99_999));
  const [founders, setFounders] = useState(160);
  const [cap, setCap] = useState(600);
  const room = roomFor(founders);
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        createWorld(name.trim() || `Terrarium ${seed}`, {
          seed,
          founders,
          maxAgents: cap,
          ...room,
        });
        notify('A new terrarium has been stocked.');
      }}
    >
      <label>
        Name
        <input
          id="new-name"
          value={name}
          placeholder="Eastern colony"
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Seed
        <input
          id="new-seed"
          type="number"
          min={1}
          value={seed}
          onChange={(e) => setSeed(Number(e.target.value) || 1)}
        />
      </label>
      <Slider
        label="Founders"
        value={founders}
        min={40}
        max={2000}
        step={20}
        onChange={(v) => (setFounders(v), setCap((c) => Math.max(c, v * 2)))}
      />
      <Slider
        label="Room for at most"
        value={cap}
        min={200}
        max={10_000}
        step={100}
        show={count(cap)}
        onChange={(v) => setCap(Math.max(v, founders))}
      />
      <p className="note">
        The same seed always gives the same world. Floor and food grow with the number of founders: this one
        will be {room.width} by {room.depth} cm. More than 1,000 agents needs a fast computer.
      </p>
      <button className="primary" type="submit">
        Create terrarium
      </button>
    </form>
  );
}

function Library() {
  const saves = useApp((s) => s.saves);
  const worlds = useApp((s) => s.worlds);
  const active = useApp((s) => s.active);
  const file = useRef<HTMLInputElement>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const current = worlds.find((w) => w.id === active);
  if (!current) return null;
  return (
    <>
      <label className="field">
        Name of this civilization
        <input
          id="world-name"
          value={current.name}
          onChange={(e) => rename(active, e.target.value)}
          onBlur={() => void autosave()}
        />
      </label>
      <div className="row">
        <button type="button" onClick={() => void autosave().then(() => notify('Saved.'))}>
          Save now
        </button>
        <button type="button" onClick={() => void snapshot()}>
          Take snapshot
        </button>
        <button
          type="button"
          onClick={async () => {
            const { data } = await universes.get(active)!.save();
            download(`${current.name.replace(/[^\w -]+/g, '')}.drosophila`, data, 'application/octet-stream');
          }}
        >
          Export file
        </button>
        <button type="button" onClick={() => file.current?.click()}>
          Import file
        </button>
        <input
          ref={file}
          id="import-file"
          type="file"
          hidden
          accept=".drosophila"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) importSave(f.name.replace(/\.drosophila$/, ''), await f.arrayBuffer());
          }}
        />
      </div>
      <ul className="list">
        {saves.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              className="plain"
              onClick={() => void openSave(s, !s.of && useApp.getState().settings.catchUp)}
            >
              <strong>{s.name}</strong>
              <small>{`Day ${s.day.toFixed(1)}, ${count(s.population)} agents. ${s.of ? 'Snapshot' : 'Saved'} ${ago(s.savedAt)}. ${(s.bytes / 1e6).toFixed(1)} MB`}</small>
            </button>
            {asked === s.id ? (
              <button
                type="button"
                className="danger"
                onClick={() => (closeWorld(s.id), void removeSave(s.id), setAsked(null))}
              >
                Delete for good
              </button>
            ) : (
              (s.of || worlds.length > 1 || s.id !== active) && (
                <button type="button" onClick={() => setAsked(s.id)}>
                  Delete
                </button>
              )
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Universes() {
  const worlds = useApp((s) => s.worlds);
  const active = useApp((s) => s.active);
  const beside = useApp((s) => s.beside);
  return (
    <>
      {worlds.length > 1 && (
        <ul className="list">
          {worlds.map((w) => (
            <li key={w.id}>
              <button
                type="button"
                className="plain"
                aria-current={w.id === active}
                onClick={() => view.activate(w.id)}
              >
                <strong>{w.name}</strong>
                <small>
                  {w.status
                    ? `Day ${w.status.day.toFixed(1)}, ${count(w.status.population)} agents`
                    : 'Opening'}
                </small>
              </button>
              {w.id !== active && (
                <button
                  type="button"
                  aria-pressed={beside === w.id}
                  onClick={() => view.beside(beside === w.id ? null : w.id)}
                >
                  Side by side
                </button>
              )}
              <button type="button" onClick={() => closeWorld(w.id)}>
                Close
              </button>
            </li>
          ))}
        </ul>
      )}
      <ul className="cards">
        {CHANGES.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => void branch(c.set, c.label, c.id === 'twin')}>
              <strong>{c.label[0].toUpperCase() + c.label.slice(1)}</strong>
              <small>{c.note}</small>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Preferences() {
  const s = useApp((q) => q.settings);
  const volume = (k: keyof Settings['volumes'], label: string) => (
    <Slider
      label={label}
      value={Math.round(s.volumes[k] * 100)}
      min={0}
      max={100}
      show={`${Math.round(s.volumes[k] * 100)}%`}
      onChange={(v) => view.settings({ volumes: { ...s.volumes, [k]: v / 100 } })}
    />
  );
  return (
    <>
      <div className="field">
        Picture quality
        <Choice
          label="Picture quality"
          value={s.quality}
          options={[
            ['auto', 'Auto'],
            ['high', 'High'],
            ['medium', 'Medium'],
            ['low', 'Low'],
          ]}
          onChange={(quality) => view.settings({ quality })}
        />
      </div>
      <p className="note">
        Quality changes the picture only. The simulation runs every agent in full at every setting.
      </p>
      <Toggle
        label="Battery saver"
        hint="Half the frame rate, lower resolution"
        on={s.saver}
        onChange={(saver) => view.settings({ saver })}
      />
      <Toggle label="Reduced motion" on={s.reduced} onChange={(reduced) => view.settings({ reduced })} />
      <Toggle
        label="Catch up on reopening"
        hint={`Simulates the time you were away, up to ${CATCH_UP_LIMIT / 240} simulated days. Nothing runs while the app is closed.`}
        on={s.catchUp}
        onChange={(catchUp) => view.settings({ catchUp })}
      />
      <Toggle
        label="Panel on the left"
        on={s.dock === 'left'}
        onChange={(v) => view.settings({ dock: v ? 'left' : 'right' })}
      />
      <Toggle label="Sound" on={!s.muted} onChange={(v) => view.settings({ muted: !v })} />
      {volume('master', 'Overall volume')}
      {volume('wings', 'Wings')}
      {volume('habitat', 'Room and rain')}
      {volume('signals', 'Signals')}
      {volume('neural', 'Neural activity of the selected agent')}
    </>
  );
}

export function TerrariumPanel() {
  const tool = useApp((s) => s.tool);
  const status = useApp((s) => activeWorld(s)?.status);
  if (!status) return null;
  const { cfg } = status;
  const set = (key: 'autoFood' | 'reproduction' | 'mortality') => (value: boolean) =>
    command({ do: 'set', key, value });
  return (
    <>
      <Block
        title="Place food"
        note="Choose a food, then tap the ground. Agents have no idea what it is until they have tasted it."
      >
        <div className="chips">
          {FRUIT_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={tool.kind === 'fruit' && tool.fruit === k}
              onClick={() =>
                useApp.setState({
                  tool:
                    tool.kind === 'fruit' && tool.fruit === k
                      ? { kind: 'look' }
                      : { kind: 'fruit', fruit: k },
                })
              }
            >
              <i className={`dot ${k}`} />
              {FRUIT_NAMES[k]}
            </button>
          ))}
        </div>
      </Block>
      <Block title="Conditions">
        <div className="chips">
          {WEATHER.map(([kind, name, note]) => {
            const on = status.disturbances.find((d) => d.kind === kind);
            return (
              <button
                key={kind}
                type="button"
                title={note}
                aria-pressed={!!on}
                onClick={() => command({ do: 'disturb', kind })}
              >
                {name}
                {on && <small>{`${((on.until - status.time) / 240).toFixed(1)} d left`}</small>}
              </button>
            );
          })}
        </div>
        <Slider
          label="Fruit supplied each day"
          value={cfg.foodPerDay}
          min={0}
          max={Math.max(600, cfg.foodPerDay)}
          step={10}
          onChange={(value) => command({ do: 'tune', key: 'foodPerDay', value })}
        />
        <Toggle label="Fruit falls on its own" on={cfg.autoFood} onChange={set('autoFood')} />
        <Toggle label="Agents reproduce" on={cfg.reproduction} onChange={set('reproduction')} />
        <Toggle label="Agents age and starve" on={cfg.mortality} onChange={set('mortality')} />
      </Block>
      <Block
        title="Parallel universes"
        note="Copy this world exactly as it stands, change one thing, and watch the two side by side. Until something differs, both copies stay identical."
      >
        <Universes />
      </Block>
      <Block title="Terrariums" note="Open worlds are saved every minute and whenever you leave the page.">
        <Library />
      </Block>
      <Block title="Start a new terrarium" open={false}>
        <NewTerrarium />
      </Block>
      <Block title="Picture and sound" open={false}>
        <Preferences />
      </Block>
    </>
  );
}
