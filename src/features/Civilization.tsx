import { useMemo } from 'react';
import { HeatMap, Network, SERIES } from '../components/charts';
import { Block, Choice, count, Toggle } from '../components/ui';
import { EMISSIONS } from '../simulation/evolution/genome';
import { jsDivergence } from '../simulation/analytics/stats';
import { activeWorld, command, useApp, view } from '../store/app';

const NAMES = EMISSIONS.slice(0, 7);

/** Signals used on each side, as shares, one pair of bars for each signal. */
function Repertoires({ list }: { list: number[][] }) {
  const sides = [0, 1].map((side) => {
    const total = new Array(7).fill(0) as number[];
    list.filter((r) => r[1] === side).forEach((r) => r.slice(2).forEach((v, k) => (total[k] += v)));
    return total;
  });
  const sums = sides.map((s) => s.reduce((a, b) => a + b, 0));
  const share = sides.map((s, i) => s.map((v) => v / Math.max(1, sums[i])));
  const top = Math.max(0.01, ...share.flat());
  return (
    <>
      <div className="legend">
        <span>
          <i style={{ background: SERIES[0] }} />
          {`West, ${count(sums[0])} signals`}
        </span>
        <span>
          <i style={{ background: SERIES[1] }} />
          {`East, ${count(sums[1])} signals`}
        </span>
      </div>
      <div className="bars pair">
        {NAMES.map((n, k) => (
          <div key={n}>
            <span>{n}</span>
            <i>
              {share.map((s, i) => (
                <b key={SERIES[i]} style={{ width: `${(100 * s[k]) / top}%`, background: SERIES[i] }} />
              ))}
            </i>
            <output>{share.map((s) => `${Math.round(s[k] * 100)}%`).join(' / ')}</output>
          </div>
        ))}
      </div>
      <p className="note">{`Difference between the sides: ${jsDivergence(sides[0], sides[1]).toFixed(3)} on a scale from 0, the same, to 1, nothing in common. Small samples differ by chance; the journal reports a difference only when shuffling agents between sides cannot explain it.`}</p>
    </>
  );
}

export function CivilizationPanel() {
  const { fields, links, sides, selected } = useApp();
  const topic = useApp((s) => activeWorld(s)?.topics.society);
  const status = useApp((s) => activeWorld(s)?.status);
  const graph = useMemo(() => {
    if (!topic) return { nodes: [], edges: [] };
    const from = links === 'messages' ? topic.messages : topic.contacts;
    const living = new Map(topic.repertoires.map((r) => [r[0], r[1]]));
    const edges = from.filter((e) => living.has(e.a) && living.has(e.b)).slice(0, 170);
    const top = Math.max(1, ...edges.map((e) => e.w));
    const degree = new Map<number, number>();
    edges.forEach((e) => [e.a, e.b].forEach((id) => degree.set(id, (degree.get(id) ?? 0) + e.w)));
    const most = Math.max(1, ...degree.values());
    return {
      nodes: [...degree].map(([id, w]) => ({ id, group: living.get(id), size: w / most })),
      edges: edges.map((e) => ({ ...e, w: e.w / top })),
    };
  }, [topic, links]);
  if (!topic || !status)
    return <p className="empty">Measuring the population. The first reading takes a second.</p>;
  const grouped = topic.groups.reduce((s, g) => s + g.length, 0);
  return (
    <>
      <Block title="Show on the ground">
        <div className="field">
          Overlay
          <Choice
            label="Overlay"
            value={fields}
            options={[
              ['none', 'None'],
              ['occupancy', 'Where they go'],
              ['chemistry', 'Chemicals'],
            ]}
            onChange={(v) => view.overlay({ fields: v })}
          />
        </div>
        <div className="field">
          Connections
          <Choice
            label="Connections"
            value={links}
            options={[
              ['none', 'None'],
              ['contacts', 'Close contact'],
              ['messages', 'Answered signals'],
            ]}
            onChange={(v) => view.overlay({ links: v })}
          />
        </div>
        <Toggle
          label="Colour agents by the side they were born on"
          on={sides}
          onChange={(v) => view.overlay({ sides: v })}
        />
      </Block>
      <Block
        title="Separation"
        note="Divide the terrarium, let the two populations live apart, then reunite them. Whether their habits drift apart is an open question each time."
      >
        <Choice
          label="Barrier"
          value={status.cfg.barrier}
          options={[
            ['none', 'Open'],
            ['glass', 'Glass wall'],
            ['opaque', 'Solid wall'],
          ]}
          onChange={(kind) => command({ do: 'barrier', kind })}
        />
        <p className="note">
          {topic.separatedFor > 0
            ? `Separated for ${(topic.separatedFor / 240).toFixed(1)} days. They cannot meet, mate, smell each other or feel each other's pulses. ${status.cfg.barrier === 'glass' ? 'Through glass they can still see each other.' : 'Nor can they see each other.'}`
            : topic.reunited
              ? 'Reunited. The journal is watching for signals crossing from one side to the other.'
              : 'The populations have never been separated.'}
        </p>
        <Repertoires list={topic.repertoires} />
      </Block>
      <Block
        title="Who meets whom"
        note={`${graph.nodes.length} agents with the strongest recent ties. ${topic.groups.length ? `${topic.groups.length} group${topic.groups.length > 1 ? 's' : ''} of six or more hold ${grouped} agents now.` : 'No group of six or more at this moment.'}`}
      >
        {graph.edges.length ? (
          <Network
            {...graph}
            selected={selected}
            onPick={view.select}
            label="Network of recent contacts. Amber agents were born on the west side and blue ones on the east."
          />
        ) : (
          <p className="empty">No ties yet.</p>
        )}
      </Block>
      <Block
        title="Unusual individuals"
        note="Descriptions of behaviour that stands more than two standard deviations out. No agent is told about them, and they change nothing."
      >
        <ul className="list">
          {topic.roles.map((r) => (
            <li key={`${r.role}${r.id}`}>
              <button
                type="button"
                className="plain"
                onClick={() => (view.select(r.id), view.camera('macro'))}
              >
                <strong>{r.role}</strong>
                <small>{`Agent ${count(r.id)}: ${r.evidence}`}</small>
              </button>
            </li>
          ))}
          {!topic.roles.length && <li className="empty">Nobody stands out yet.</li>}
        </ul>
      </Block>
      <Block title="Where they spend their time">
        <HeatMap data={topic.heat} size={topic.heatSize} label="Floor plan shaded by time spent" />
      </Block>
    </>
  );
}
