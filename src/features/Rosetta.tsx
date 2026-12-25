import { useState } from 'react';
import { LineChart } from '../components/charts';
import { Block, Choice, count, Fact, Glyph, p3, pct, Slider } from '../components/ui';
import { signalName, TILES, type SignalSpec } from '../simulation/communication/signals';
import {
  assess,
  lifts,
  MIN_PROBES,
  MIN_REFERENCE,
  STATES,
  type AgentEntry,
  type HumanEntry,
  type Status as Verdict,
} from '../simulation/analytics/rosetta';
import { FULL_LESSON } from '../simulation/experiments/lesson';
import { PLATFORM } from '../simulation/environment/terrain';
import { SHAPES } from '../simulation/senses/shapes';
import { activeWorld, command, universes, useApp, view } from '../store/app';

const DAY = 240;
const MARK: Record<Verdict, string> = {
  Collecting: 'wait',
  'Correlation only': 'wait',
  'Attraction, cause unknown': 'maybe',
  'Supported association': 'yes',
  'Generalised association': 'yes',
  'Not supported': 'no',
};
const EXPLAIN: Record<Verdict, string> = {
  Collecting: `Show it at least ${MIN_PROBES} times without food nearby to test for a response.`,
  'Correlation only':
    'It has appeared with food, but has never been tested alone. Nothing can be said about learning yet.',
  'Attraction, cause unknown': `Agents approach it more than chance. Learning has not been separated from curiosity or innate preference: that takes ${MIN_REFERENCE} showings before any pairing, and a clear rise after it.`,
  'Supported association':
    'Agents approach it without food, more than before pairing or more than signals that were never paired.',
  'Generalised association': 'The response also holds at three or more places far from any pairing.',
  'Not supported':
    'Approach is not reliably higher than in an identical world without the signal, or is higher by less than five points.',
};

function Composer() {
  const { spec, tool } = useApp();
  const lesson = useApp((s) => activeWorld(s)?.status?.lesson);
  const set = (change: Partial<SignalSpec>) => useApp.setState({ spec: { ...spec, ...change } });
  const use = (kind: 'signal' | 'pair') =>
    useApp.setState({ tool: tool.kind === kind ? { kind: 'look' } : { kind } });
  const id = useApp((s) => s.active);
  return (
    <Block
      title="Compose a signal"
      note="Agents receive only its colour, outline, flashes and movement. Neither of you starts out knowing what it means."
    >
      <div className="composer">
        <div className="stage">
          <Glyph spec={spec} size={84} />
          <strong>{signalName(spec)}</strong>
        </div>
        <div>
          <div className="shapes" role="radiogroup" aria-label="Shape">
            {SHAPES.map((shape) => (
              <button
                key={shape}
                type="button"
                role="radio"
                aria-checked={shape === spec.shape}
                aria-label={shape}
                onClick={() => set({ shape })}
              >
                <Glyph spec={{ ...spec, shape, flashes: 0, motion: 'still' }} size={26} />
              </button>
            ))}
          </div>
          <Slider
            label="Colour"
            style="hue"
            value={spec.hue}
            min={0}
            max={359}
            show={`${spec.hue}°`}
            onChange={(hue) => set({ hue, sat: 0.9 })}
          />
          <div className="field">
            Flashes
            <Choice
              compact
              label="Flashes"
              value={spec.flashes}
              options={[
                [0, 'Steady'],
                [1, '1'],
                [2, '2'],
                [3, '3'],
              ]}
              onChange={(flashes) => set({ flashes })}
            />
          </div>
          <div className="field">
            Movement
            <Choice
              compact
              label="Movement"
              value={spec.motion}
              options={[
                ['still', 'Still'],
                ['orbit', 'Circling'],
              ]}
              onChange={(motion) => set({ motion })}
            />
          </div>
        </div>
      </div>
      <div className="row">
        <button
          type="button"
          className="primary"
          aria-pressed={tool.kind === 'signal'}
          onClick={() => use('signal')}
        >
          Project it
        </button>
        <button type="button" aria-pressed={tool.kind === 'pair'} onClick={() => use('pair')}>
          Project with food
        </button>
      </div>
      <p className="note">
        {tool.kind === 'signal' || tool.kind === 'pair'
          ? 'Tap the ground to place it. It stays lit for 25 seconds of simulated time.'
          : 'Pair it with food several times, then show it alone somewhere new.'}
      </p>
      {lesson ? (
        <div className="lesson">
          <strong>{`Teaching ${lesson.name.toLowerCase()}`}</strong>
          <progress value={lesson.done} max={lesson.total} />
          <p className="note">{`${{ before: 'Testing curiosity before any food', pairing: 'Pairing with food', after: 'Testing without food, at new places' }[lesson.phase]}. Showing ${lesson.done} of ${lesson.total}.`}</p>
          <button type="button" onClick={() => universes.get(id)?.lesson(null)}>
            Stop
          </button>
        </div>
      ) : (
        <>
          <button type="button" onClick={() => universes.get(id)?.lesson({ spec, ...FULL_LESSON })}>
            Run a full lesson
          </button>
          <p className="note">
            {`${FULL_LESSON.before} tests, ${FULL_LESSON.pairings} pairings with food, then ${FULL_LESSON.after} tests: 20 simulated minutes, or 2 minutes at 10x. As in laboratory studies, food is withheld during the tests, so some agents will starve.`}
          </p>
        </>
      )}
      <div className="field">
        Send a vibration through the ground
        <div className="chips">
          {[1, 2, 3, 4].map((pulses) => (
            <button
              key={pulses}
              type="button"
              aria-pressed={tool.kind === 'pulse' && tool.pulses === pulses}
              onClick={() => useApp.setState({ tool: { kind: 'pulse', pulses } })}
            >
              {`${pulses} pulse${pulses > 1 ? 's' : ''}`}
            </button>
          ))}
        </div>
      </div>
    </Block>
  );
}

function Platform() {
  const tiles = useApp((s) => activeWorld(s)?.topics.rosetta?.data.tiles);
  const scene = useApp((s) => universes.get(s.active)?.scene);
  if (!tiles || !scene?.cfg.platform) return null;
  const answer = (i: number) => {
    const x = scene.platform.x + ((i % 3) - 1) * PLATFORM.pitch;
    const z = scene.platform.z + (Math.floor(i / 3) - 1) * PLATFORM.pitch;
    command({ do: 'fruit', kind: 'drop', x: x + 0.5, z: z + 0.3, mass: 0.8 });
  };
  const all = tiles.reduce((s, t) => s + t.presses, 0);
  return (
    <Block
      title="The platform"
      note="Agents light a tile by pressing it. Tap a tile here to answer with a drop of sugar beside it. If they come to press the tile you answer more often, the journal will say so."
    >
      <div className="tiles">
        {TILES.map((spec, i) => (
          <button
            key={spec.hue}
            type="button"
            onClick={() => answer(i)}
            aria-label={`Answer tile ${i + 1}, pressed ${tiles[i].presses} times`}
          >
            <Glyph spec={spec} size={34} />
            <span>{count(tiles[i].presses)}</span>
            <small>{all ? pct(tiles[i].presses / all) : '0%'}</small>
          </button>
        ))}
      </div>
      <p className="note">{`${count(all)} presses so far, and ${count(tiles.reduce((s, t) => s + t.answered, 0))} answers from you.`}</p>
    </Block>
  );
}

function Rates({ value, base, ci }: { value: number; base: number; ci: [number, number] }) {
  return (
    <div className="rates">
      <div>
        <span>Approached it</span>
        <i>
          <b className="a" style={{ width: pct(value) }} />
          <em style={{ left: pct(ci[0]), width: pct(ci[1] - ci[0]) }} />
        </i>
        <output>{pct(value)}</output>
      </div>
      <div>
        <span>Same places, no signal</span>
        <i>
          <b className="b" style={{ width: pct(base) }} />
        </i>
        <output>{pct(base)}</output>
      </div>
    </div>
  );
}

function Entry({ h, all }: { h: HumanEntry; all: HumanEntry[] }) {
  const a = assess(h, all);
  const knows = useApp(
    (s) => activeWorld(s)?.topics.rosetta?.knowledge.find((k) => k.key === h.key)?.share ?? 0,
  );
  const knowledge = useApp((s) => s.knowledge);
  const id = useApp((s) => s.active);
  const [meaning, setMeaning] = useState(h.meaning);
  const [note, setNote] = useState(h.note);
  const save = () => universes.get(id)?.annotate(h.key, { meaning, note });
  return (
    <article className="entry">
      <header>
        <Glyph spec={h.spec} size={56} />
        <div>
          <h4>{h.name}</h4>
          <span className={`verdict ${MARK[a.status]}`}>{a.status}</span>
        </div>
      </header>
      <p className="note">{EXPLAIN[a.status]}</p>
      {a.probes > 0 && <Rates value={a.response} base={a.baseline} ci={a.responseCI} />}
      <dl className="facts">
        <Fact label="Showings">{`${h.presentations.length}, ${a.paired} beside food`}</Fact>
        <Fact label="Confidence">{a.probes >= 2 ? `${p3(a.p)}, ${a.probes} tests` : 'Not enough tests'}</Fact>
        <Fact label="Agents that approached">{count(h.agents.length)}</Fact>
        <Fact label="Generations">{h.generations.length}</Fact>
        <Fact label="Rise since before pairing">
          {a.before === null || a.learnedP === null
            ? 'Not tested'
            : `${((a.response - a.baseline - a.before) * 100).toFixed(0)} points, ${p3(a.learnedP)}`}
        </Fact>
        <Fact label="At new places">
          {a.elsewhere === null
            ? 'Not tested'
            : `${pct(a.elsewhere)} over ${a.places} place${a.places === 1 ? '' : 's'}`}
        </Fact>
        <Fact label="Living agents that value it">{pct(knows)}</Fact>
        <Fact label="First shown">{`Day ${(h.first / DAY).toFixed(1)}`}</Fact>
      </dl>
      <button
        type="button"
        aria-pressed={knowledge === h.key}
        onClick={() => view.overlay({ knowledge: knowledge === h.key ? null : h.key })}
      >
        {knowledge === h.key ? 'Stop marking who values it' : 'Mark who values it in the terrarium'}
      </button>
      {a.alternatives.length > 0 && (
        <details>
          <summary>{`Other explanations, ${a.alternatives.length}`}</summary>
          <ul>
            {a.alternatives.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </details>
      )}
      <label className="field">
        Your proposed meaning
        <input
          id={`meaning-${h.key}`}
          value={meaning}
          placeholder="Food may be here"
          onChange={(e) => setMeaning(e.target.value)}
          onBlur={save}
        />
      </label>
      <label className="field">
        Your notes and objections
        <textarea
          id={`note-${h.key}`}
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={save}
        />
      </label>
    </article>
  );
}

function FromAgents({ list, bits }: { list: AgentEntry[]; bits: number }) {
  const total = list.reduce((s, a) => s + a.count, 0);
  return (
    <Block
      title="Signals from the agents"
      note={`${count(total)} recorded. Knowing which signal an agent made removes ${bits.toFixed(3)} bits of uncertainty about what it was doing. Zero would mean the signals carry nothing.`}
    >
      <table>
        <thead>
          <tr>
            <th>Signal</th>
            <th>Heard</th>
            <th>Most typical of</th>
            <th>Listeners came</th>
          </tr>
        </thead>
        <tbody>
          {list.map((a) => {
            const l = lifts(a, list);
            const k = l.indexOf(Math.max(...l));
            return (
              <tr key={a.name}>
                <td>
                  {a.name}
                  <small>{`${count(a.agents.length)} agents`}</small>
                </td>
                <td>{count(a.count)}</td>
                <td>
                  {a.count > 20 ? STATES[k] : 'too few'}
                  {a.count > 20 && <small>{`${l[k].toFixed(1)}x other signals`}</small>}
                </td>
                <td>
                  {a.heard ? pct(a.came / a.heard) : 'none near'}
                  {a.shamHeard > 0 && (
                    <small>{`${pct(a.shamCame / a.shamHeard)} beside a silent agent`}</small>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="note">
        Regular use in one state is a cue. It does not show that an agent means to inform anyone.
      </p>
    </Block>
  );
}

export function RosettaPanel() {
  const topic = useApp((s) => activeWorld(s)?.topics.rosetta);
  const human = topic?.data.human ?? [];
  const known = human.slice(0, 4);
  return (
    <>
      <Composer />
      <Platform />
      <Block
        title="The Rosetta Stone"
        note="Every number is counted from this terrarium. The comparison is an exact copy of the world, stepped alongside, in which your signal was never shown."
      >
        {human.length ? (
          [...human].reverse().map((h) => <Entry key={h.key} h={h} all={human} />)
        ) : (
          <p className="empty">No signals yet. Project one to open its entry.</p>
        )}
      </Block>
      {known.length > 0 && topic && (
        <LineChart
          title="Living agents that value each signal"
          format={(v) => pct(v)}
          series={known.map((h) => ({
            name: h.name,
            points: topic.data.timeline
              .filter((t) => t.share[h.key] !== undefined)
              .map((t) => [t.day, t.share[h.key]]),
          }))}
          note="Rises with learning. Falls with forgetting, and with the deaths of those who learned."
        />
      )}
      {topic && <FromAgents list={topic.data.agent} bits={topic.bits} />}
      <Block title="What the evidence can show" open={false}>
        <dl className="ladder">
          <Fact label="Correlation">
            The signal and food occurred together. This is your doing and says nothing about the agents.
          </Fact>
          <Fact label="Learned association">
            Agents approach the signal alone, more than they did before pairing.
          </Fact>
          <Fact label="Generalisation">They do so in places where it was never paired.</Fact>
          <Fact label="Intentional signalling">
            Would need agents to signal more when a listener can respond, and to stop when it has. This
            application does not test for it and never claims it.
          </Fact>
          <Fact label="Symbolic communication">
            Would need signals to combine and to refer to absent things. Levels 10 and 11 test simple forms of
            this. In the reference runs, both failed.
          </Fact>
        </dl>
      </Block>
    </>
  );
}
