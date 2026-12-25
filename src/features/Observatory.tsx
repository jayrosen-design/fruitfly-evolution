import { useMemo, useState } from 'react';
import { HeatMap, LineChart, SERIES, useWidth, type Series } from '../components/charts';
import { Block, copy, count, download, pct } from '../components/ui';
import { GENES } from '../simulation/evolution/genome';
import type { Ancestor, Metrics } from '../simulation/analytics/society';
import { activeWorld, notify, useApp, type World } from '../store/app';

type Numeric = Exclude<keyof Metrics, 'mix'>;
const METRICS: [Numeric, string][] = [
  ['population', 'Population'],
  ['generation', 'Mean generation'],
  ['energy', 'Mean energy'],
  ['intake', 'Energy eaten per agent per day'],
  ['signalling', 'Signals per agent per day'],
  ['signalEntropy', 'Signal entropy, bits'],
  ['signalInformation', 'Signal information about side, bits'],
  ['behaviouralDiversity', 'Behavioural diversity, bits'],
  ['geneticDiversity', 'Genetic diversity'],
  ['grouped', 'Share living in groups'],
  ['payoff', 'Answers to signals that led to a meal'],
  ['learnRate', 'Learning-rate gene'],
  ['curiosity', 'Curiosity gene'],
  ['socialLearning', 'Social-learning gene'],
  ['complexity', 'Strong controller connections'],
];
const line = (h: Metrics[], name: string, read: (m: Metrics) => number): Series => ({
  name,
  points: h.map((m) => [m.day, read(m)]),
});

/** Share of agents still alive at each age, from recorded deaths. */
function Survival({ ages }: { ages: number[] }) {
  const sorted = [...ages].sort((a, b) => a - b);
  const points = sorted.map((a, i): [number, number] => [a, 1 - (i + 1) / sorted.length]);
  return (
    <LineChart
      title="Survival by age"
      height={120}
      format={pct}
      area
      series={[{ name: 'Still alive', points: [[0, 1], ...points] }]}
      note={`From ${count(ages.length)} deaths. The horizontal axis is age in days.`}
    />
  );
}

/** Every recorded life as a line from birth to death, joined to its parents, for the largest families. */
function Lineages({ list, now }: { list: Ancestor[]; now: number }) {
  const [ref, width] = useWidth();
  const { rows, height } = useMemo(() => {
    const byId = new Map(list.map((a) => [a.id, a]));
    const kids = new Map<number, Ancestor[]>();
    list.forEach((a) => a.a && byId.has(a.a) && kids.set(a.a, [...(kids.get(a.a) ?? []), a]));
    const size = (a: Ancestor): number => 1 + (kids.get(a.id) ?? []).reduce((s, k) => s + size(k), 0);
    const roots = list
      .filter((a) => !a.a || !byId.has(a.a))
      .map((a) => [a, size(a)] as const)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 5);
    const out: { a: Ancestor; y: number; from?: number; root: number }[] = [];
    const walk = (a: Ancestor, root: number, from?: number) => {
      if (out.length > 120) return;
      const y = out.length;
      out.push({ a, y, from, root });
      (kids.get(a.id) ?? []).sort((p, q) => p.born - q.born).forEach((k) => walk(k, root, y));
    };
    roots.forEach(([a], i) => walk(a, i));
    return { rows: out, height: Math.max(60, out.length * 5 + 24) };
  }, [list]);
  const start = Math.min(...rows.map((r) => r.a.born), now - 1);
  const X = (t: number) => 6 + ((t - start) / Math.max(1, now - start)) * (width - 12);
  return (
    <div ref={ref}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Family tree of the five largest maternal lines"
      >
        {rows.map(({ a, y, from, root }) => (
          <g key={a.id} stroke={SERIES[root % 4]} strokeOpacity={a.died < 0 ? 1 : 0.45} fill="none">
            <title>{`Agent ${a.id}, generation ${a.generation}${a.died < 0 ? ', alive' : ''}`}</title>
            {from !== undefined && (
              <path d={`M${X(a.born)},${from * 5 + 8}V${y * 5 + 8}`} strokeOpacity={0.3} />
            )}
            <path
              d={`M${X(a.born)},${y * 5 + 8}H${X(a.died < 0 ? now : a.died)}`}
              strokeWidth={2}
              strokeLinecap="round"
            />
          </g>
        ))}
      </svg>
      <p className="note">
        The five largest families by first parent. Each line is one life, from hatching to death. Bright lines
        are alive.
      </p>
    </div>
  );
}

/** What share of all signals each kind made up, in blocks of time. */
function SignalMix({ history }: { history: Metrics[] }) {
  const names = ['Chemicals', 'One or two pulses', 'Three or four pulses'];
  const block = Math.max(1, Math.floor(history.length / 60));
  const points = Array.from({ length: Math.ceil(history.length / block) }, (_, i) => {
    const part = history.slice(i * block, i * block + block);
    const sum = [0, 0, 0];
    part.forEach((m) => m.mix?.forEach((v, k) => (sum[k < 3 ? 0 : k < 5 ? 1 : 2] += v)));
    return [part[0].day, sum, Math.max(1, sum[0] + sum[1] + sum[2])] as const;
  });
  return (
    <LineChart
      title="How signalling has changed"
      format={pct}
      series={names.map((name, k) => ({ name, points: points.map(([d, s, n]) => [d, s[k] / n]) }))}
      note="Share of all signals. Tile presses are counted separately in Rosetta."
    />
  );
}

const csv = (h: Metrics[]) => {
  const keys = METRICS.map(([k]) => k);
  return [
    ['day', ...keys, 'births', 'deaths', 'starved'].join(','),
    ...h.map((m) => [m.day, ...keys.map((k) => m[k]), m.births, m.deaths, m.starved].join(',')),
  ].join('\n');
};

function Data({ world }: { world: World }) {
  const h = world.topics.history;
  if (!h) return null;
  const json = () =>
    JSON.stringify(
      {
        name: world.name,
        status: world.status,
        history: h.history,
        ancestry: h.ancestry,
        deathAges: h.deathAges,
        journal: world.journal,
        rosetta: world.topics.rosetta?.data,
      },
      null,
      1,
    );
  return (
    <Block
      title="Take the data away"
      note="Everything here is simulated. No record describes a real animal or person."
    >
      <div className="row">
        <button type="button" onClick={() => download('history.csv', csv(h.history), 'text/csv')}>
          Download CSV
        </button>
        <button type="button" onClick={() => download('terrarium.json', json(), 'application/json')}>
          Download JSON
        </button>
        <button
          type="button"
          onClick={() =>
            void copy(csv(h.history)).then((ok) => notify(ok ? 'Copied.' : 'The browser refused to copy.'))
          }
        >
          Copy CSV
        </button>
      </div>
    </Block>
  );
}

export function ObservatoryPanel() {
  const world = useApp(activeWorld);
  const worlds = useApp((s) => s.worlds);
  const stats = useApp((s) => s.stats);
  const [metric, setMetric] = useState<Numeric>('population');
  const topic = world?.topics.history;
  if (!world?.status || !topic) return <p className="empty">Collecting the record.</p>;
  const { status } = world;
  const h = topic.history;
  const last = h.at(-1);
  const others = worlds.filter((w) => !w.replay && w.topics.history?.history.length);
  return (
    <>
      <div className="stats">
        <div>
          <small>Agents</small>
          <b>{count(status.population)}</b>
          <span>{`${count(status.births)} births, ${count(status.deaths)} deaths`}</span>
        </div>
        <div>
          <small>Latest generation</small>
          <b>{status.maxGeneration}</b>
          <span>{`mean ${(last?.generation ?? 0).toFixed(1)}`}</span>
        </div>
        <div>
          <small>Simulation</small>
          <b>{`${status.rate.toFixed(status.rate < 10 ? 1 : 0)}x`}</b>
          <span>{`${count(Math.round((status.rate / 0.1) * status.population))} agent steps a second`}</span>
        </div>
        <div>
          <small>Picture</small>
          <b>{`${Math.round(stats.fps)} fps`}</b>
          <span>{`${stats.quality} quality at ${Math.round(stats.scale * 100)}% resolution`}</span>
        </div>
      </div>
      <LineChart title="Population" area series={[line(h, 'Agents', (m) => m.population)]} />
      <LineChart
        title="Births and deaths"
        series={[
          line(h, 'Births', (m) => m.births),
          line(h, 'Deaths', (m) => m.deaths),
          line(h, 'Starved', (m) => m.starved),
        ]}
        note="In each sampling interval."
      />
      <LineChart
        title="Food"
        series={[line(h, 'Fruit lying in the terrarium', (m) => m.fruit)]}
        area
        note={`Agents now eat ${(last?.intake ?? 0).toFixed(2)} units of energy each a day.`}
      />
      <Survival ages={topic.deathAges} />
      <SignalMix history={h} />
      <LineChart
        title="Diversity"
        series={[
          line(h, 'Signals, bits', (m) => m.signalEntropy),
          line(h, 'Behaviour, bits', (m) => m.behaviouralDiversity),
        ]}
        note="Entropy of the signals in use and of what agents are doing. Lower signal entropy means more agents are using the same few signals."
      />
      <LineChart
        title="What selection is doing"
        series={(['learnRate', 'curiosity', 'socialLearning'] as const).map((g) => {
          const start = GENES.find(([n]) => n === g)![1];
          return line(
            h,
            { learnRate: 'Learning rate', curiosity: 'Curiosity', socialLearning: 'Social learning' }[g],
            (m) => m[g] / start,
          );
        })}
        note="Mean gene values relative to the founders' average. With few parents, drift alone can move them this much."
      />
      <Block title="Family trees">
        <Lineages list={topic.ancestry} now={status.time} />
      </Block>
      <Block title="Where they spend their time">
        <HeatMap data={topic.heat} size={topic.heatSize} label="Floor plan shaded by time spent" />
      </Block>
      <Block
        title="Compare worlds"
        note={
          others.length > 1
            ? undefined
            : 'Branch this world in Terrarium to compare it with a copy in which one thing is different.'
        }
      >
        <label className="field">
          Measure
          <select id="metric" value={metric} onChange={(e) => setMetric(e.target.value as Numeric)}>
            {METRICS.map(([k, name]) => (
              <option key={k} value={k}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <LineChart
          title={METRICS.find(([k]) => k === metric)![1]}
          height={160}
          series={others.slice(0, 4).map((w) => line(w.topics.history!.history, w.name, (m) => m[metric]))}
          note={
            others.length > 1
              ? 'One world of each kind is an anecdote. Use Experiments to repeat a comparison over many seeds.'
              : undefined
          }
        />
      </Block>
      <Data world={world} />
    </>
  );
}
