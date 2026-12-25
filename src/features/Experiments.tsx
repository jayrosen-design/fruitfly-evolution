import { useEffect, useRef, useState } from 'react';
import reference from '../../docs/results.json';
import { Paired } from '../components/charts';
import { Block, Choice, Fact, p3, Slider } from '../components/ui';
import * as db from '../persistence/db';
import { EXPERIMENTS, type Experiment } from '../simulation/experiments/levels';
import type { Report } from '../simulation/experiments/report';
import { activeWorld, notify, universes, useApp } from '../store/app';
import { runExperiment } from '../workers/experiments';

const results = reference.reports as unknown as Report[];
const fixed = (v: number) => (Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(3));

function Result({ e, r }: { e: Experiment; r: Report }) {
  return (
    <div className="result">
      <span
        className={`verdict ${r.verdict === 'supported' ? 'yes' : r.verdict === 'not supported' ? 'no' : 'wait'}`}
      >
        {r.verdict[0].toUpperCase() + r.verdict.slice(1)}
      </span>
      <Paired
        a={e.a}
        b={e.b}
        unit={e.unit}
        rows={r.replicates.map((q, i) => ({ seed: r.seeds[i], a: q.a, b: q.b }))}
      />
      <dl className="facts">
        <Fact label="Difference">{fixed(r.difference)}</Fact>
        <Fact label="95% interval">{`${fixed(r.ci[0])} to ${fixed(r.ci[1])}`}</Fact>
        <Fact label="Permutation test">{p3(r.p)}</Fact>
        <Fact label="Effect size">{`d = ${r.effectSize.toFixed(2)}`}</Fact>
        {Object.entries(r.notes).map(([k, v]) => (
          <Fact key={k} label={k[0].toUpperCase() + k.slice(1)}>
            {fixed(v)}
          </Fact>
        ))}
      </dl>
    </div>
  );
}

function Level({ e, open, onOpen }: { e: Experiment; open: boolean; onOpen: (v: boolean) => void }) {
  const [who, setWho] = useState<'naive' | 'mine'>('naive');
  const [n, setN] = useState(8);
  const [from, setFrom] = useState(5000);
  const [done, setDone] = useState(-1);
  const [mine, setMine] = useState<db.ReportRecord | null>(null);
  const abort = useRef<AbortController | null>(null);
  const name = useApp((s) => activeWorld(s)?.name ?? '');
  const past = results.find((r) => r.id === e.id);
  useEffect(() => {
    if (open)
      void db
        .all('reports')
        .then((all) =>
          setMine(all.filter((r) => r.report.id === e.id).sort((a, b) => b.at - a.at)[0] ?? null),
        );
  }, [open, e.id]);
  useEffect(() => () => abort.current?.abort(), []);
  const go = async () => {
    abort.current = new AbortController();
    setDone(0);
    try {
      const u = universes.get(useApp.getState().active);
      const source = who === 'mine' ? (await u!.save()).data : undefined;
      const report = await runExperiment(
        e.id,
        Array.from({ length: n }, (_, i) => from + i),
        { source, onProgress: setDone, signal: abort.current.signal },
      );
      if (report) {
        const record: db.ReportRecord = {
          key: `${e.id}/${Date.now()}`,
          at: Date.now(),
          population: who === 'mine' ? `Agents from ${name}` : 'Naive founders',
          report,
        };
        setMine(record);
        await db.put('reports', record).catch(() => {});
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error));
    }
    setDone(-1);
  };
  return (
    <details
      className="level"
      open={open}
      id={`level-${e.id}`}
      onToggle={(ev) => ev.currentTarget.open !== open && onOpen(ev.currentTarget.open)}
    >
      <summary>
        <span className="number">{e.level}</span>
        <span>
          <strong>{e.title}</strong>
          <small>{e.question}</small>
        </span>
        {past && (
          <span className={`verdict ${past.verdict === 'supported' ? 'yes' : 'no'}`}>
            {past.verdict === 'supported' ? 'Supported' : 'Not supported'}
          </span>
        )}
      </summary>
      {open && (
        <div>
          <p>{e.design}</p>
          <div className="field">
            Who takes part
            <Choice
              label="Who takes part"
              value={who}
              options={[
                ['naive', 'Naive founders'],
                ['mine', 'A sample of this terrarium'],
              ]}
              onChange={setWho}
            />
          </div>
          <Slider label="Worlds" value={n} min={6} max={24} onChange={setN} />
          <label className="field">
            First seed
            <input
              id={`seed-${e.id}`}
              type="number"
              value={from}
              min={1}
              onChange={(ev) => setFrom(Number(ev.target.value) || 1)}
            />
          </label>
          {who === 'mine' && (
            <p className="note">
              These worlds share the same agents. They measure this one population and say nothing about
              populations in general.
            </p>
          )}
          {done >= 0 ? (
            <div className="lesson">
              <progress value={done} max={n} />
              <p className="note">{`${done} of ${n} worlds finished. The terrarium keeps running, more slowly.`}</p>
              <button type="button" onClick={() => abort.current?.abort()}>
                Stop
              </button>
            </div>
          ) : (
            <button type="button" className="primary" onClick={() => void go()}>
              Run the experiment
            </button>
          )}
          {mine && (
            <>
              <h4>{`Your latest run: ${mine.population}`}</h4>
              <Result e={e} r={mine.report} />
            </>
          )}
          {past && (
            <>
              <h4>{`Reference run: naive founders, seeds ${past.seeds[0]} to ${past.seeds[past.seeds.length - 1]}`}</h4>
              <Result e={e} r={past} />
            </>
          )}
          <h4>What this cannot show</h4>
          <ul>
            {e.cautions.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </details>
  );
}

export function ExperimentsPanel() {
  const wanted = useApp((s) => s.wanted);
  const [open, setOpen] = useState<string | null>(wanted);
  useEffect(() => {
    if (!wanted) return;
    setOpen(wanted);
    useApp.setState({ wanted: null });
    requestAnimationFrame(() =>
      document.getElementById(`level-${wanted}`)?.scrollIntoView({ block: 'start' }),
    );
  }, [wanted]);
  const good = results.filter((r) => r.verdict === 'supported').length;
  return (
    <>
      <Block
        title="Twelve questions"
        note={`Each level compares two conditions in separate worlds. A world is one observation, however many agents live in it. In the reference runs ${good} of ${results.length} levels were supported and ${results.length - good} were not.`}
      >
        {EXPERIMENTS.map((e) => (
          <Level
            key={e.id}
            e={e}
            open={open === e.id}
            onOpen={(v) => setOpen((o) => (v ? e.id : o === e.id ? null : o))}
          />
        ))}
      </Block>
    </>
  );
}
