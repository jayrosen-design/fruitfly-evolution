import { useEffect, useState } from 'react';
import { Block, count, download, Fact, p3 } from '../components/ui';
import * as db from '../persistence/db';
import type { Discovery } from '../simulation/analytics/discovery';
import { activeWorld, openReplay, useApp, view } from '../store/app';

const DAY = 240;

/** Where the evidence for each kind of finding can be examined. */
export function investigate(d: Discovery): void {
  useApp.setState({ toast: null });
  if (
    d.kind === 'divergence' ||
    d.kind === 'transmission' ||
    d.kind === 'group-movement' ||
    d.kind === 'gathering'
  ) {
    view.section('civilization');
    view.overlay(
      d.kind === 'gathering' || d.kind === 'group-movement' ? { fields: 'occupancy' } : { sides: true },
    );
  } else view.section('rosetta');
}

export function control(d: Discovery): void {
  useApp.setState({ wanted: d.experiment, toast: null });
  view.section('experiments');
}

export function Actions({ d, world }: { d: Discovery; world: string }) {
  return (
    <div className="row">
      <button type="button" className="primary" onClick={() => void openReplay(world, d)}>
        View replay
      </button>
      <button type="button" onClick={() => investigate(d)}>
        Investigate
      </button>
      <button type="button" onClick={() => control(d)}>
        Run control experiment
      </button>
    </div>
  );
}

function Finding({ d, world }: { d: Discovery; world: string }) {
  return (
    <article className="finding">
      <small>{`Discovery ${String(d.number).padStart(3, '0')}. Day ${(d.time / DAY).toFixed(2)}, mean generation ${d.generation}, population ${count(d.population)}`}</small>
      <h4>{d.title}</h4>
      <p>{d.summary}</p>
      <dl className="facts">
        {d.evidence.map(([k, v]) => (
          <Fact key={k} label={k}>
            {v}
          </Fact>
        ))}
        <Fact label={d.test}>{p3(d.p)}</Fact>
      </dl>
      <details>
        <summary>{`Other explanations, ${d.alternatives.length}`}</summary>
        <ul>
          {d.alternatives.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </details>
      <Actions d={d} world={world} />
    </article>
  );
}

function Notes({ world, day }: { world: string; day: number }) {
  const [notes, setNotes] = useState<db.NoteRecord[]>([]);
  const [text, setText] = useState('');
  const load = () =>
    db
      .all('notes')
      .then((all) => setNotes(all.filter((n) => n.terrarium === world).sort((a, b) => b.at - a.at)));
  useEffect(() => void load(), [world]);
  return (
    <Block title="Field notes">
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          void db
            .put('notes', {
              key: `${world}/${Date.now()}`,
              at: Date.now(),
              day,
              text: text.trim(),
              terrarium: world,
            })
            .then(load);
          setText('');
        }}
      >
        <label>
          What did you see?
          <textarea id="field-note" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <button type="submit">Add note</button>
      </form>
      <ul className="list">
        {notes.map((n) => (
          <li key={n.key}>
            <div className="plain">
              <p>{n.text}</p>
              <small>{`Day ${n.day.toFixed(2)}, ${new Date(n.at).toLocaleString()}`}</small>
            </div>
            <button type="button" onClick={() => void db.drop('notes', n.key).then(load)}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    </Block>
  );
}

export function JournalPanel() {
  const world = useApp(activeWorld);
  if (!world) return null;
  const { journal } = world;
  return (
    <>
      <Block
        title="Findings"
        note="An entry appears when a written criterion is met twice, at least 40 simulated seconds apart. A finding says something is unlikely to be chance. It does not say why it happened."
      >
        {journal.length ? (
          [...journal].reverse().map((d) => <Finding key={d.number} d={d} world={world.id} />)
        ) : (
          <p className="empty">
            Nothing has met a criterion yet. Weeks may pass in a terrarium before anything does, and some
            things may never happen.
          </p>
        )}
        {journal.length > 0 && (
          <button
            type="button"
            onClick={() => download('journal.json', JSON.stringify(journal, null, 1), 'application/json')}
          >
            Download findings
          </button>
        )}
      </Block>
      <Notes world={world.id} day={world.status?.day ?? 0} />
      <Block title="What counts as a finding" open={false}>
        <dl className="ladder">
          <Fact label="Learned association">
            Approach to a signal shown alone beats an identical world without it, and beats approach before
            pairing.
          </Fact>
          <Fact label="Agent signal tied to a state">
            One signal is used in one state at least 1.5 times as often as the others, by twelve or more
            agents.
          </Fact>
          <Fact label="Group movement">
            Neighbours travel together more than agents picked at random over the same seconds.
          </Fact>
          <Fact label="Social learning">
            Agents that never ate beside a signal but have watched others eat value it more than agents that
            have not.
          </Fact>
          <Fact label="Tradition">
            Agents born after the last pairing, which never ate while any light was on, value the signal. The
            first population did not.
          </Fact>
          <Fact label="Divergence">
            Separated populations use signals in different proportions, tested by shuffling agents between
            sides.
          </Fact>
          <Fact label="Cultural transmission">
            After reunion, a signal common on one side spreads among agents of the other.
          </Fact>
          <Fact label="Reciprocal exchange">
            More of the presses of each agent go to the tile you answer than before you began, and agents
            standing on it press more often.
          </Fact>
          <Fact label="New combination">
            A signal never paired with food draws more approach than either trained signal it combines.
          </Fact>
          <Fact label="Gathering place">Agents crowd a spot with no food, light or platform nearby.</Fact>
        </dl>
      </Block>
    </>
  );
}
