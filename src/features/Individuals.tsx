import { useMemo, useState } from 'react';
import { Block, count, Fact, Meter } from '../components/ui';
import { LOG, MODE_NAMES } from '../simulation/agents/population';
import { GENES } from '../simulation/evolution/genome';
import { activeWorld, notify, useApp, view } from '../store/app';
import type { Detail, Lineup } from '../workers/protocol';
import { Brain, BrainKey } from './Brain';

const DAY = 240;

function history(d: Detail): string[] {
  const say = ([t, kind, v]: [number, number, number]) => {
    const when = `Day ${(t / DAY).toFixed(2)}`;
    switch (kind) {
      case LOG.HATCHED:
        return `${when}: hatched`;
      case LOG.MEAL:
        return `${when}: fed on something sweet`;
      case LOG.BITTER:
        return `${when}: tasted something bitter`;
      case LOG.PRESS:
        return `${when}: pressed tile ${v + 1}`;
      case LOG.PARENT:
        return `${when}: laid an egg with ${count(v)}`;
      case LOG.OBSERVED:
        return `${when}: saw another agent feed for the first time, ${count(v)}`;
      default:
        return when;
    }
  };
  return d.log.map(say).reverse();
}

/** Two generations back and one forward. */
function Family({ d }: { d: Detail }) {
  const ancestry = useApp((s) => activeWorld(s)?.topics.history?.ancestry);
  const parents = d.parents.filter(Boolean);
  const link = (id: number) => (
    <button key={id} type="button" className="link" onClick={() => view.select(id)}>
      {count(id)}
    </button>
  );
  const grand = (id: number) => ancestry?.find((a) => a.id === id);
  return (
    <div className="family">
      <div>
        <small>Grandparents</small>
        {parents
          .flatMap((p) => [grand(p)?.a, grand(p)?.b])
          .filter((v): v is number => !!v)
          .map(link)}
        {!parents.length && <span>None, this is a founder</span>}
      </div>
      <div>
        <small>Parents</small>
        {parents.length ? parents.map(link) : <span>None</span>}
      </div>
      <div>
        <small>{`This agent, generation ${d.generation}`}</small>
        <b>{count(d.id)}</b>
      </div>
      <div>
        <small>{`Offspring, ${d.children.length}`}</small>
        {d.children.slice(0, 12).map(link)}
        {!d.children.length && <span>None yet</span>}
      </div>
    </div>
  );
}

function Genes({ d }: { d: Detail }) {
  return (
    <div className="genes">
      {GENES.map(([name, , lo, hi, says], g) => (
        <div key={name} title={says}>
          <span>{says}</span>
          <i>
            <em style={{ left: `${(100 * (d.geneMeans[g] - lo)) / (hi - lo)}%` }} />
            <b style={{ left: `${(100 * (d.genes[g] - lo)) / (hi - lo)}%` }} />
          </i>
          <output>{d.genes[g].toPrecision(2)}</output>
        </div>
      ))}
      <p className="note">
        The dot is this agent. The line is the living average. These numbers are inherited; memories are not.
      </p>
    </div>
  );
}

function Selected({ d }: { d: Detail }) {
  if (!d.alive) {
    return (
      <Block
        title={`Agent ${count(d.id)} has died`}
        note={
          d.age > 0
            ? `It lived ${(d.age / DAY).toFixed(1)} days and belonged to generation ${d.generation}.`
            : undefined
        }
      >
        <button type="button" onClick={() => view.select(0)}>
          Choose another
        </button>
      </Block>
    );
  }
  return (
    <>
      <Block
        title={`Agent ${count(d.id)}`}
        note={`Generation ${d.generation}, ${(d.age / DAY).toFixed(1)} days old, ${MODE_NAMES[d.mode]}.`}
      >
        <div className="row">
          <button type="button" onClick={() => view.camera('macro')}>
            Follow
          </button>
          <button type="button" onClick={() => view.camera('fly')}>
            See through its eyes
          </button>
          <button type="button" onClick={() => view.camera('neural')}>
            Watch its brain
          </button>
        </div>
        <Meter label="Energy" value={d.energy} />
        <Meter label="Fatigue" value={d.fatigue} />
        <Meter label="Health" value={d.health} />
        <dl className="facts">
          <Fact label="Meals">{count(d.meals)}</Fact>
          <Fact label="Signals made">{count(d.signals)}</Fact>
          <Fact label="Tiles pressed">{count(d.presses)}</Fact>
          <Fact label="Times it saw another feed">{count(d.observed)}</Fact>
          <Fact label="Distance travelled">{`${(d.travelled / 100).toFixed(1)} m`}</Fact>
          <Fact label="Things it values">{`${d.short.reduce((n, v, i) => n + (v + d.long[i] > 0.15 ? 1 : 0), 0)} of ${d.short.length} memory cells`}</Fact>
        </dl>
      </Block>
      <Block title="Family">
        <Family d={d} />
      </Block>
      <Block title="Its history" open={false}>
        <ol className="history">
          {history(d).map((line, i) => (
            <li key={`${line}${i}`}>{line}</li>
          ))}
        </ol>
      </Block>
      <Block title="What it inherited" open={false}>
        <Genes d={d} />
      </Block>
    </>
  );
}

const ORDERS: [string, (a: Lineup) => number][] = [
  ['Most meals', (a) => a.meals],
  ['Oldest', (a) => a.age],
  ['Youngest', (a) => -a.age],
  ['Most signals', (a) => a.signals],
  ['Most tile presses', (a) => a.presses],
  ['Widest travelled', (a) => a.travelled],
  ['Latest generation', (a) => a.generation],
];

export function IndividualsPanel() {
  const { selected, compared, details } = useApp();
  const topic = useApp((s) => activeWorld(s)?.topics.individuals);
  const [order, setOrder] = useState(0);
  const [find, setFind] = useState('');
  const list = topic?.list;
  const sorted = useMemo(
    () =>
      [...(list ?? [])]
        .filter((a) => !find || String(a.id).startsWith(find))
        .sort((a, b) => ORDERS[order][1](b) - ORDERS[order][1](a))
        .slice(0, 60),
    [list, order, find],
  );
  const d = details.get(selected);
  const other = details.get(compared);
  const roles = new Map(topic?.roles.map((r) => [r.id, r]));
  const naive = () => {
    const a = [...(list ?? [])]
      .filter((q) => q.id !== selected)
      .sort((x, y) => x.meals - y.meals || x.age - y.age)[0];
    if (a) view.compare(a.id);
    else notify('There is no other agent to compare with.');
  };
  return (
    <>
      {d && <Selected d={d} />}
      {d?.alive && (
        <Block
          title="Compare brains"
          note="Put an experienced agent beside a naive one. Slow time to 0.1x to follow single decisions."
        >
          {other?.alive ? (
            <>
              <div className="versus">
                <span>{`${count(d.id)}: ${d.meals} meals`}</span>
                <Brain id={d.id} height={300} />
                <span>{`${count(other.id)}: ${other.meals} meals`}</span>
                <Brain id={other.id} height={300} />
              </div>
              <BrainKey />
              <button type="button" onClick={() => view.compare(0)}>
                Stop comparing
              </button>
            </>
          ) : (
            <button type="button" onClick={naive}>
              Compare with the least experienced agent
            </button>
          )}
        </Block>
      )}
      <Block
        title={d ? 'Everyone else' : 'Who lives here'}
        note={d ? undefined : 'Tap an agent in the terrarium, or choose one below.'}
      >
        <div className="row">
          <label className="field">
            Sort by
            <select id="order" value={order} onChange={(e) => setOrder(Number(e.target.value))}>
              {ORDERS.map(([name], i) => (
                <option key={name} value={i}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Find by number
            <input
              id="find"
              inputMode="numeric"
              value={find}
              onChange={(e) => setFind(e.target.value.replace(/\D/g, ''))}
            />
          </label>
        </div>
        <table>
          <thead>
            <tr>
              <th>Agent</th>
              <th>Age</th>
              <th>Meals</th>
              <th>Signals</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((a) => (
              <tr key={a.id} aria-selected={a.id === selected}>
                <td>
                  <button type="button" className="link" onClick={() => view.select(a.id)}>
                    {count(a.id)}
                  </button>
                  {roles.has(a.id) && (
                    <small title={roles.get(a.id)!.evidence}>{roles.get(a.id)!.role}</small>
                  )}
                </td>
                <td>{`${(a.age / DAY).toFixed(1)} d`}</td>
                <td>{count(a.meals)}</td>
                <td>{count(a.signals)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Block>
    </>
  );
}
