import { useEffect, useMemo, useRef, useState } from 'react';
import type { Inset } from '../rendering/camera';
import { Stage, type Quality } from '../rendering/stage';
import type { Edge } from '../simulation/analytics/society';
import { command, universes, useApp, view, type World } from '../store/app';

/** The stage in front, for the keyboard and for sound. */
export const front: { stage: Stage | null } = { stage: null };

const LEVELS: Quality[] = ['high', 'medium', 'low'];

/** A first guess at what this device can draw. It is lowered later if frames stay slow. */
function guess(): Quality {
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl?.getExtension('WEBGL_debug_renderer_info');
  const name = String(info && gl ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  if (/swiftshader|llvmpipe|software/i.test(name)) return 'low';
  return matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 4) < 6
    ? 'medium'
    : 'high';
}
let auto: Quality | null = null;

const strongest = (edges: Edge[]) => {
  const top = Math.max(1, ...edges.map((e) => e.w));
  return edges.slice(0, 260).map((e) => ({ a: e.a, b: e.b, w: e.w / top }));
};

export function Viewport({
  world,
  main,
  inset,
  onMenu,
}: {
  world: World;
  main: boolean;
  inset: Inset;
  onMenu: (m: { x: number; z: number; at: [number, number] }) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const [level, setLevel] = useState<Quality>(() => (auto ??= guess()));
  const s = useApp();
  const quality = s.settings.quality === 'auto' ? level : s.settings.quality;
  const { id } = world;
  const society = world.topics.society;

  useEffect(() => {
    const u = universes.get(id);
    if (!world.ready || !u?.scene || !canvas.current) return undefined;
    let poor = 0;
    let made: Stage;
    try {
      made = new Stage(canvas.current, u, quality, {
        onPick: (agent) => {
          if (useApp.getState().active !== id) view.activate(id);
          view.select(agent);
        },
        onGround: (x, z, how, at) => {
          const { tool, spec, active } = useApp.getState();
          if (active !== id) {
            if (how === 'tap') view.activate(id);
            return;
          }
          if (how === 'hold') {
            const r = canvas.current!.getBoundingClientRect();
            onMenu({ x, z, at: [at[0] + r.left, at[1] + r.top] });
          } else if (tool.kind === 'fruit') command({ do: 'fruit', kind: tool.fruit, x, z });
          else if (tool.kind === 'pulse') command({ do: 'pulse', pulses: tool.pulses, x, z });
          else if (tool.kind === 'signal' || tool.kind === 'pair') {
            command({ do: 'signal', spec, x, z, seconds: 25 });
            if (tool.kind === 'pair') command({ do: 'fruit', kind: 'drop', x: x + 0.7, z, mass: 5 });
          }
        },
        onStats: (q) => {
          if (front.stage !== made) return;
          useApp.setState({ stats: q });
          poor = q.scale <= 0.5 && q.fps < 24 ? poor + 1 : 0;
          if (poor > 5 && useApp.getState().settings.quality === 'auto') {
            auto = LEVELS[Math.min(2, LEVELS.indexOf(quality) + 1)];
            setLevel(auto);
          }
        },
      });
    } catch {
      useApp.setState({
        notice:
          'This browser could not start WebGL 2, so the terrarium cannot be drawn. The simulation and every other section still work.',
      });
      return undefined;
    }
    stage.current = made;
    return () => {
      made.dispose();
      stage.current = null;
      if (front.stage === made) front.stage = null;
    };
  }, [id, world.ready, quality, onMenu]);

  const links = useMemo(
    () =>
      s.links === 'none' || !society
        ? []
        : strongest(s.links === 'messages' ? society.messages : society.contacts),
    [s.links, society],
  );
  const spec = s.tool.kind === 'signal' || s.tool.kind === 'pair' ? s.spec : null;
  useEffect(() => {
    const now = stage.current;
    if (!now) return;
    if (main) front.stage = now;
    now.raining = !!world.status?.disturbances.some((d) => d.kind === 'rain');
    now.barrier = world.status?.cfg.barrier ?? 'none';
    now.set({
      camera: main || !['macro', 'fly', 'neural'].includes(s.camera) ? s.camera : 'terrarium',
      selected: main ? s.selected : 0,
      compared: main ? s.compared : 0,
      reduced: s.settings.reduced,
      saver: s.settings.saver,
      fields: s.fields,
      occupancy: society ? { data: society.heat, size: society.heatSize } : null,
      links: main ? links : [],
      knowledge: main && !!s.knowledge,
      sides: s.sides,
      preview: main ? spec : null,
    });
  });
  const { left, right, top, bottom } = inset;
  useEffect(
    () => stage.current?.set({ inset: { left, right, top, bottom } }),
    [left, right, top, bottom, id, world.ready, quality],
  );

  return (
    <canvas
      key={`${id}/${quality}`}
      ref={canvas}
      className="view"
      data-tool={s.tool.kind}
      tabIndex={-1}
      role="img"
      aria-label={`${world.name}, seen through the glass`}
    />
  );
}
