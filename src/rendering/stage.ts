import * as THREE from 'three';
import type { SignalSpec } from '../simulation/communication/signals';
import { Terrain } from '../simulation/environment/terrain';
import { FRAME, STRIDE } from '../workers/protocol';
import type { Universe } from '../workers/universe';
import { Rig, type CameraMode, type Inset } from './camera';
import { Flies, FLY_LENGTH } from './flies';
import { Habitat } from './habitat';
import { Lens } from './lens';
import { beam, ringTexture, softDisc } from './textures';
import { Things, type FieldView } from './things';

export type Quality = 'high' | 'medium' | 'low';

export interface StageView {
  camera: CameraMode;
  selected: number;
  compared: number;
  reduced: boolean;
  /** Halve the frame rate and resolution. */
  saver: boolean;
  fields: FieldView;
  occupancy: { data: Float32Array; size: [number, number] } | null;
  /** Pairs of agent ids with a weight from 0 to 1. */
  links: { a: number; b: number; w: number }[];
  /** Mark agents by how strongly they value the overlay's signal. */
  knowledge: boolean;
  sides: boolean;
  preview: SignalSpec | null;
  /** Parts of the canvas covered by panels, in CSS pixels. */
  inset: Inset;
}

export interface StageEvents {
  onPick: (id: number) => void;
  onGround: (x: number, z: number, how: 'tap' | 'hold', screen: [number, number]) => void;
  onStats: (s: { fps: number; quality: Quality; scale: number }) => void;
}

const DETAIL = {
  high: {
    grass: 3000,
    moss: 15000,
    ferns: 24,
    leaves: 54,
    shadows: true,
    near: 70,
    dpr: 2,
    samples: 4,
    bloom: 0.55,
    dust: 700,
  },
  medium: {
    grass: 1600,
    moss: 7000,
    ferns: 16,
    leaves: 36,
    shadows: true,
    near: 36,
    dpr: 1.5,
    samples: 4,
    bloom: 0.5,
    dust: 350,
  },
  low: {
    grass: 700,
    moss: 2200,
    ferns: 9,
    leaves: 24,
    shadows: false,
    near: 16,
    dpr: 1,
    samples: 0,
    bloom: 0,
    dust: 120,
  },
};

const MAX_LINKS = 500;

// A wing that catches the lamp at the right angle is hundreds of times brighter than paper, which bloom turns into a white square.
THREE.ShaderChunk.opaque_fragment += '\ngl_FragColor.rgb = min(gl_FragColor.rgb, vec3(3.0));';

/** Light that glass, eyes and wings reflect: a dark room with a warm strip above and cool panels at the sides. */
function surroundings(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x0b0c0e);
  const panel = (
    c: number,
    k: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
  ) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(sx, sy, sz),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }),
    );
    m.position.set(x, y, z);
    room.add(m);
  };
  panel(0xffd9a6, 9, 0, 9, 0, 9, 0.2, 2.4);
  panel(0xffe8cc, 2.4, -7, 5, 5, 0.2, 5, 5);
  panel(0x9cc4d0, 1.7, 9, 3, -3, 0.2, 6, 7);
  panel(0x6f7f6a, 0.5, 0, 2, -10, 16, 6, 0.2);
  panel(0x2a211a, 1, 0, -6, 0, 24, 0.2, 24);
  const p = new THREE.PMREMGenerator(renderer);
  const t = p.fromScene(room, 0.035).texture;
  p.dispose();
  return t;
}

/** One terrarium on one canvas. It reads a universe and never writes to it. */
export class Stage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly lens: Lens;
  private readonly rig: Rig;
  private readonly terrain: Terrain;
  private readonly habitat: Habitat;
  private readonly things: Things;
  private readonly flies: Flies;
  private readonly sun = new THREE.DirectionalLight(0xffe2b8, 3);
  private readonly moon = new THREE.DirectionalLight(0x8fb4d8, 0.4);
  private readonly fill = new THREE.HemisphereLight(0xcfd8d4, 0x2a1d12, 0.5);
  private readonly shaft: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly dust: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly shadows: THREE.InstancedMesh;
  private readonly halos: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly links: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly marker: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly blend: Float32Array;
  /** Where each row was last drawn: x, y, z, heading. */
  private readonly drawn: Float32Array;
  private readonly rowOf = new Map<number, number>();
  private thingsVersion = -1;
  private handle = 0;
  private last = 0;
  private clock = 0;
  private shadowAt = 0;
  private light = 0.6;
  private scale = 1;
  private readonly frames = { n: 0, since: 0, slow: 0 };
  private readonly stopListening: () => void;
  private director = { until: 0, row: -1, id: 0, spin: 0.1 };
  view: StageView = {
    camera: 'terrarium',
    selected: 0,
    compared: 0,
    reduced: false,
    saver: false,
    fields: 'none',
    occupancy: null,
    links: [],
    knowledge: false,
    sides: false,
    preview: null,
    inset: { left: 0, right: 0, top: 0, bottom: 0 },
  };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly universe: Universe,
    private readonly quality: Quality,
    private readonly events: StageEvents,
  ) {
    const detail = DETAIL[quality];
    const { cfg } = universe.scene!;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = detail.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.lens = new Lens(detail.samples);
    this.lens.bloom = detail.bloom;
    this.terrain = new Terrain(cfg);
    this.rig = new Rig(cfg);
    this.habitat = new Habitat(this.terrain, detail);
    this.things = new Things(this.terrain);
    this.flies = new Flies(cfg.maxAgents, detail.near);
    this.blend = new Float32Array(cfg.maxAgents * 4);
    this.drawn = new Float32Array(cfg.maxAgents * 4);

    const { scene } = this;
    const { size } = this.rig;
    scene.background = new THREE.Color(0x0a0b0d);
    scene.fog = new THREE.Fog(0x0a0b0d, 70 * size, 230 * size);
    scene.environment = surroundings(this.renderer);
    scene.add(
      this.habitat.group,
      this.things.group,
      this.flies.group,
      this.sun,
      this.sun.target,
      this.moon,
      this.fill,
    );
    this.moon.position.set(-14, 26, -18);
    const { sun } = this;
    sun.castShadow = detail.shadows;
    sun.shadow.mapSize.setScalar(quality === 'high' ? 2048 : 1024);
    Object.assign(sun.shadow.camera, {
      left: -26 * size,
      right: 26 * size,
      top: 22 * size,
      bottom: -22 * size,
      near: 4,
      far: 90 * size,
    });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    sun.shadow.radius = 3;

    const { width: w, depth: d, height: h } = cfg;
    this.shaft = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 1.05, h + 1),
      new THREE.MeshBasicMaterial({
        map: beam(),
        color: 0xffcf94,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.shaft.position.set(0, h / 2 + 1, -1);
    this.shaft.renderOrder = 9;
    scene.add(this.shaft);

    const motes = new Float32Array(Math.round(detail.dust * size) * 3).map((_, i) =>
      i % 3 === 0 ? (Math.random() - 0.5) * w : i % 3 === 1 ? Math.random() * h : (Math.random() - 0.5) * d,
    );
    this.dust = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(motes, 3)),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uLight: { value: 1 }, uHeight: { value: h }, uScale: { value: 1 } },
        vertexShader: `uniform float uTime, uHeight, uScale; varying float vA;
          void main(){ vec3 p = position; float s = fract(sin(dot(position.xz, vec2(12.9, 78.2))) * 43758.5);
            p.y = mod(p.y - uTime * (0.05 + 0.12 * s), uHeight); p.x += sin(uTime * 0.13 + s * 40.0) * 0.9; p.z += cos(uTime * 0.11 + s * 60.0) * 0.9;
            vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; vA = (0.3 + 0.7 * s) * smoothstep(1.5, 6.0, -mv.z);
            gl_PointSize = uScale * (0.4 + s) * 34.0 / -mv.z; }`,
        fragmentShader:
          'uniform float uLight; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.86, 0.64) * smoothstep(0.5, 0.1, d) * vA * uLight * 0.4, 1.0); }',
      }),
    );
    this.dust.frustumCulled = false;
    this.dust.renderOrder = 9;
    scene.add(this.dust);

    const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.shadows = new THREE.InstancedMesh(
      flat(),
      new THREE.MeshBasicMaterial({
        map: softDisc(),
        color: 0x000000,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      }),
      cfg.maxAgents,
    );
    this.halos = new THREE.InstancedMesh(
      flat(),
      new THREE.MeshBasicMaterial({
        map: softDisc(0.1),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      cfg.maxAgents,
    );
    [this.shadows, this.halos].forEach((m, k) => {
      m.frustumCulled = false;
      m.renderOrder = 1 + k;
      m.count = 0;
      scene.add(m);
    });
    this.marker = new THREE.Mesh(
      flat(),
      new THREE.MeshBasicMaterial({
        map: ringTexture(),
        color: 0x9adbe6,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      }),
    );
    this.marker.renderOrder = 10;
    scene.add(this.marker);
    const line = new THREE.BufferGeometry();
    line.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(MAX_LINKS * 6), 3).setUsage(THREE.DynamicDrawUsage),
    );
    line.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(MAX_LINKS * 6), 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.links = new THREE.LineSegments(
      line,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      }),
    );
    this.links.frustumCulled = false;
    this.links.renderOrder = 10;
    scene.add(this.links);

    this.stopListening = this.listen();
    this.handle = requestAnimationFrame(this.frame);
  }

  set(change: Partial<StageView>): void {
    const was = this.view;
    this.view = { ...was, ...change };
    this.rig.reduced = this.view.reduced;
    if (change.inset) this.fitted = '';
    if (change.camera && change.camera !== was.camera) {
      this.rig.setMode(change.camera);
      this.director.until = 0;
    }
  }

  // ---------- pointer ----------

  private listen(): () => void {
    const { canvas, rig } = this;
    const touches = new Map<number, [number, number]>();
    let moved = 0;
    let hold = 0;
    let held = false;
    let gap = 0;
    const at = (e: PointerEvent | WheelEvent): [number, number] => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const down = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      touches.set(e.pointerId, at(e));
      moved = touches.size > 1 ? 99 : 0;
      held = false;
      gap = 0;
      clearTimeout(hold);
      if (touches.size === 1 && e.button === 0) {
        const p = at(e);
        hold = window.setTimeout(() => {
          if (moved > 8) return;
          held = true;
          const g = this.groundAt(...p);
          if (g) this.events.onGround(g[0], g[1], 'hold', p);
        }, 520);
      }
    };
    const move = (e: PointerEvent) => {
      const p = at(e);
      const q = touches.get(e.pointerId);
      if (!q) {
        this.hover = p;
        return;
      }
      const [dx, dy] = [p[0] - q[0], p[1] - q[1]];
      touches.set(e.pointerId, p);
      if (touches.size === 1) {
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved < 6) return;
        if (e.buttons === 2 || e.shiftKey) rig.pan(dx, dy);
        else rig.orbit(dx, dy);
      } else if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (gap) rig.zoom(gap / Math.max(1, d));
        gap = d;
        rig.pan(dx / 2, dy / 2);
      }
    };
    const up = (e: PointerEvent) => {
      clearTimeout(hold);
      const p = touches.get(e.pointerId);
      touches.delete(e.pointerId);
      gap = 0;
      if (!p || moved > 8 || held || e.type === 'pointercancel' || e.button === 2) return;
      const id = this.flyAt(p[0], p[1], e.pointerType === 'mouse' ? 18 : 30);
      const g = this.groundAt(...p);
      if (this.view.preview || !id) {
        if (g) this.events.onGround(g[0], g[1], 'tap', p);
      } else this.events.onPick(id);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      rig.zoom(Math.exp(Math.max(-80, Math.min(80, e.deltaY)) * 0.0016));
    };
    const leave = () => (this.hover = null);
    const menu = (e: Event) => e.preventDefault();
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('contextmenu', menu);
    return () => {
      clearTimeout(hold);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('contextmenu', menu);
    };
  }

  private hover: [number, number] | null = null;
  /** Keyboard control of the camera. */
  nudge(what: 'left' | 'right' | 'up' | 'down' | 'in' | 'out'): void {
    if (what === 'in' || what === 'out') this.rig.zoom(what === 'in' ? 0.86 : 1.16);
    else
      this.rig.orbit(
        what === 'left' ? 34 : what === 'right' ? -34 : 0,
        what === 'up' ? 26 : what === 'down' ? -26 : 0,
      );
  }

  private flyAt(px: number, py: number, reach: number): number {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const v = new THREE.Vector3();
    let best = 0;
    let near = reach;
    this.rowOf.forEach((row, id) => {
      const o = row * 4;
      v.set(this.drawn[o], this.drawn[o + 1] + 0.1, this.drawn[o + 2]).project(this.rig.camera);
      if (v.z > 1) return;
      const dist = Math.hypot(((v.x + 1) / 2) * w - px, ((1 - v.y) / 2) * h - py);
      if (dist < near) [near, best] = [dist, id];
    });
    return best;
  }

  /** Where a screen point meets the ground, or null outside the glass. */
  private groundAt(px: number, py: number): [number, number] | null {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const { camera } = this.rig;
    const dir = new THREE.Vector3((px / w) * 2 - 1, 1 - (py / h) * 2, 0.5)
      .unproject(camera)
      .sub(camera.position)
      .normalize();
    const { width, depth } = this.terrain.cfg;
    const p = camera.position.clone();
    const step = 0.25;
    const far = camera.position.length() + 60;
    for (let t = 0; t < far; t += step) {
      p.addScaledVector(dir, step);
      if (
        Math.abs(p.x) < width / 2 - 0.4 &&
        Math.abs(p.z) < depth / 2 - 0.4 &&
        p.y <= this.terrain.height(p.x, p.z)
      )
        return [p.x, p.z];
    }
    return null;
  }

  // ---------- drawing ----------

  private readonly frame = (t: number): void => {
    this.handle = requestAnimationFrame(this.frame);
    if (document.hidden) return;
    if (this.view.saver && t - this.last < 31) return;
    const dt = Math.min(0.1, (t - this.last) / 1000 || 0.016);
    this.last = t;
    this.clock += dt;
    this.fit();
    this.draw(dt, performance.now());
    this.measure(t);
  };

  private fitted = '';
  private fit(): void {
    const { canvas, view } = this;
    const dpr =
      Math.min(window.devicePixelRatio || 1, view.saver ? 1 : DETAIL[this.quality].dpr) * this.scale;
    const w = Math.max(2, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(canvas.clientHeight * dpr));
    const fitted = `${w}x${h}`;
    if (this.fitted === fitted) return;
    this.fitted = fitted;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.lens.resize(w, h);
    this.rig.resize(canvas.clientWidth || 1, canvas.clientHeight || 1, view.inset);
    this.dust.material.uniforms.uScale.value = h / 700;
  }

  /** Resolution, and nothing else, falls when frames are slow. The simulation is never touched. */
  private measure(t: number): void {
    const f = this.frames;
    f.n++;
    if (t - f.since < 1000) return;
    const fps = (f.n * 1000) / (t - f.since);
    f.n = 0;
    f.since = t;
    f.slow = fps < (this.view.saver ? 20 : 38) ? f.slow + 1 : 0;
    if (f.slow >= 4 && this.scale > 0.5) {
      this.scale = Math.max(0.5, this.scale * 0.8);
      f.slow = 0;
    }
    this.events.onStats({ fps, quality: this.quality, scale: this.scale });
  }

  private draw(dt: number, now: number): void {
    const { universe: u, view, rig, terrain } = this;
    const { current, previous } = u;
    if (!current) return;
    if (u.thingsVersion !== this.thingsVersion) {
      this.thingsVersion = u.thingsVersion;
      terrain.rebuild(u.fruit);
      this.things.setFruit(u.fruit);
      this.things.setEggs(u.eggs);
      this.shadowAt = 0;
    }
    const gap = previous ? Math.max(8, Math.min(260, current.at - previous.at)) : 1;
    const mix = previous ? Math.min(1, (now - current.at) / gap) : 1;
    const time = previous ? previous.time + (current.time - previous.time) * mix : current.time;
    const day = time / terrain.cfg.dayLength;
    this.sky(day - Math.floor(day), current.light, dt, now);
    this.swarm(current.agents, previous?.agents ?? current.agents, mix, dt);

    if (view.fields === 'occupancy' && view.occupancy)
      this.things.setOverlay('occupancy', view.occupancy.data, ...view.occupancy.size);
    else if (view.fields === 'chemistry' && u.fields)
      this.things.setOverlay(
        'chemistry',
        u.fields,
        Math.round(terrain.cfg.width),
        Math.round(terrain.cfg.depth),
      );
    else this.things.setOverlay('none', null, 0, 0);
    const spot = view.preview && this.hover ? this.groundAt(...this.hover) : null;
    this.things.preview(spot ? view.preview : null, spot?.[0] ?? 0, spot?.[1] ?? 0);
    this.things.update(time, this.clock, u.signals, u.tiles, u.pulses, this.raining, dt);

    this.shoot(dt, now);
    rig.update(dt, this.head(view.selected));
    const { lens } = this;
    lens.eye = rig.inside;
    // One facet covers about 4.5 degrees, as in the animal.
    lens.facets = rig.camera.fov / 4.5;
    const close = rig.distance < 14 && !lens.eye;
    lens.focus = rig.distance;
    const wide = this.quality === 'high' ? 0.22 : 0;
    lens.aperture =
      this.quality === 'low'
        ? 0
        : close
          ? 1.5 - rig.distance * 0.07
          : view.camera === 'civilization'
            ? 0
            : wide;
    lens.exposure = (1.22 + 0.75 * (1 - this.light)) * (view.camera === 'civilization' ? 0.72 : 1);
    lens.render(this.renderer, this.scene, rig.camera, this.clock);
  }

  /** Where the viewer listens from, and which way is right. */
  ear(): { x: number; y: number; z: number; rx: number; rz: number } {
    const { position: p, matrixWorld: m } = this.rig.camera;
    return { x: p.x, y: p.y, z: p.z, rx: m.elements[0], rz: m.elements[2] };
  }

  raining = false;
  barrier: 'none' | 'opaque' | 'glass' = 'none';

  private sky(day: number, light: number, dt: number, now: number): void {
    this.light += (light - this.light) * Math.min(1, dt * 2.5);
    const l = this.light;
    const a = Math.PI * (0.16 + 0.68 * Math.min(1, day / 0.62));
    const { sun, moon, fill } = this;
    sun.position.set(-Math.cos(a) * 26, 14 + Math.sin(a) * 24, 13).multiplyScalar(this.rig.size);
    const low = 1 - Math.sin(a);
    sun.color.setRGB(1, 0.86 - 0.22 * low, 0.66 - 0.36 * low);
    sun.intensity = 4.6 * l;
    moon.intensity = 0.85 * (1 - l) + 0.12;
    fill.intensity = 0.22 + 0.7 * l;
    this.scene.environmentIntensity = 0.26 + 0.5 * l;
    this.shaft.material.opacity = 0.17 * l;
    this.shaft.rotation.y = Math.atan2(this.rig.camera.position.x, this.rig.camera.position.z);
    this.dust.material.uniforms.uTime.value = this.clock;
    this.dust.material.uniforms.uLight.value = 0.15 + l;
    this.habitat.update(
      this.view.reduced ? 0 : this.clock,
      l,
      Math.min(1, 1 - l + (this.raining ? 0.5 : 0)),
      this.barrier,
      this.rig.camera.position,
    );
    if (now - this.shadowAt > 400) {
      this.shadowAt = now;
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  private swarm(a: Float32Array, b: Float32Array, mix: number, dt: number): void {
    const { flies, blend, drawn, view, rowOf, terrain, rig } = this;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const cam = rig.camera.position;
    const ease = Math.min(1, dt * 9);
    let shadows = 0;
    let halos = 0;
    rowOf.clear();
    flies.begin();
    for (let i = 0, o = 0; o < a.length; i++, o += STRIDE) {
      const id = a[o];
      if (!id) continue;
      rowOf.set(id, i);
      const q = b[o] === id ? b : a;
      const x = q[o + FRAME.x] + (a[o + FRAME.x] - q[o + FRAME.x]) * mix;
      const y = q[o + FRAME.y] + (a[o + FRAME.y] - q[o + FRAME.y]) * mix;
      const z = q[o + FRAME.z] + (a[o + FRAME.z] - q[o + FRAME.z]) * mix;
      const turn = a[o + FRAME.heading] - q[o + FRAME.heading];
      const heading = q[o + FRAME.heading] + Math.atan2(Math.sin(turn), Math.cos(turn)) * mix;
      const step = a[o + FRAME.gait] - q[o + FRAME.gait];
      const gait = q[o + FRAME.gait] + (step < -500 ? step + 1000 : step) * mix;
      const mode = a[o + FRAME.mode];
      const e = i * 4;
      const goal = [
        mode === 1 ? 1 : 0,
        mode === 2 ? 1 : 0,
        mode === 3 ? 1 : 0,
        a[o + FRAME.emission] >= 4 && a[o + FRAME.emission] < 8 && mode !== 1 ? 1 : 0,
      ];
      for (let k = 0; k < 4; k++) blend[e + k] += (goal[k] - blend[e + k]) * ease;
      const cos = Math.cos(heading);
      const sin = Math.sin(heading);
      const floor = terrain.height(x, z);
      const rise =
        mode === 1
          ? 0.25
          : Math.atan2(
              terrain.height(x + cos * 0.2, z + sin * 0.2) - terrain.height(x - cos * 0.2, z - sin * 0.2),
              0.4,
            );
      drawn[e] = x;
      drawn[e + 1] = y;
      drawn[e + 2] = z;
      drawn[e + 3] = heading;
      const lift = Math.max(0, y - floor);
      const small = 0.72 * Math.max(0, 1 - lift / 2.5);
      if (small > 0.05)
        this.shadows.setMatrixAt(
          shadows++,
          m.makeScale(small * 1.15, 1, small).setPosition(x, floor + 0.035, z),
        );
      const away = (x - cam.x) ** 2 + (y - cam.y) ** 2 + (z - cam.z) ** 2;
      // Left out of the picture only: the agent whose eyes these are, and any that stands against the lens.
      if (id === view.selected ? rig.inside : away < 2) continue;
      const value = a[o + FRAME.value];
      if (view.knowledge && value > 0.02) {
        c.setRGB(1, 0.66, 0.24).multiplyScalar(Math.min(1, value * 2.4) * 0.85);
        this.halos.setColorAt(halos, c);
        this.halos.setMatrixAt(halos++, m.makeScale(1.7, 1, 1.7).setPosition(x, y + 0.05, z));
      } else if (view.sides) {
        c.setHex(a[o + FRAME.side] ? 0x2b9cc7 : 0xc98a2b).multiplyScalar(0.6);
        this.halos.setColorAt(halos, c);
        this.halos.setMatrixAt(halos++, m.makeScale(1.5, 1, 1.5).setPosition(x, y + 0.05, z));
      }
      flies.add(
        {
          x,
          y: mode === 1 ? y : Math.max(y, floor),
          z,
          heading,
          pitch: Math.max(-0.7, Math.min(0.7, rise)),
          gait,
          seed: (id * 0.618) % 1,
          flight: blend[e],
          feeding: blend[e + 1],
          resting: blend[e + 2],
          singing: blend[e + 3],
          tint: a[o + FRAME.tint],
          bright: 0.75 + 0.3 * Math.min(1, a[o + FRAME.energy] * 1.4),
        },
        away < 170,
      );
    }
    flies.commit(this.clock);
    [
      [this.shadows, shadows],
      [this.halos, halos],
    ].forEach(([mesh, n]) => {
      const q = mesh as THREE.InstancedMesh;
      q.count = n as number;
      if (n) q.instanceMatrix.needsUpdate = true;
      if (n && q.instanceColor) q.instanceColor.needsUpdate = true;
    });

    const s = rowOf.get(view.selected);
    this.marker.visible = s !== undefined && !rig.inside && rig.distance > 7;
    if (s !== undefined) {
      this.marker.position.set(drawn[s * 4], drawn[s * 4 + 1] + 0.05, drawn[s * 4 + 2]);
      this.marker.scale.setScalar(Math.max(1.1, rig.distance * 0.032));
    }

    const pos = this.links.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.links.geometry.getAttribute('color') as THREE.BufferAttribute;
    let n = 0;
    view.links.slice(0, MAX_LINKS).forEach((l) => {
      const p = rowOf.get(l.a);
      const q = rowOf.get(l.b);
      if (p === undefined || q === undefined) return;
      pos.setXYZ(n * 2, drawn[p * 4], drawn[p * 4 + 1] + 0.2, drawn[p * 4 + 2]);
      pos.setXYZ(n * 2 + 1, drawn[q * 4], drawn[q * 4 + 1] + 0.2, drawn[q * 4 + 2]);
      const k = 0.15 + 0.85 * l.w;
      col.setXYZ(n * 2, 0.17 * k, 0.61 * k, 0.78 * k);
      col.setXYZ(n * 2 + 1, 0.17 * k, 0.61 * k, 0.78 * k);
      n++;
    });
    this.links.visible = n > 0;
    this.links.geometry.setDrawRange(0, n * 2);
    pos.needsUpdate = n > 0;
    col.needsUpdate = n > 0;
  }

  private head(id: number) {
    const row = this.rowOf.get(id);
    if (row === undefined) return null;
    const [x, y, z, heading] = this.drawn.subarray(row * 4, row * 4 + 4);
    const reach = 0.3 * FLY_LENGTH;
    return {
      x: x + Math.cos(heading) * reach,
      y: y + 0.16,
      z: z + Math.sin(heading) * reach,
      heading,
      pitch: 0,
    };
  }

  /** Keep the subject of a close view in frame, and in cinematic mode choose what to watch. */
  private shoot(dt: number, now: number): void {
    const { view, rig, director, drawn, rowOf } = this;
    if (view.camera === 'macro' || view.camera === 'neural') {
      const row = rowOf.get(view.selected);
      if (row !== undefined) rig.follow(drawn[row * 4], drawn[row * 4 + 1] + 0.1, drawn[row * 4 + 2]);
      return;
    }
    if (view.camera !== 'cinematic') return;
    if (now > director.until || (director.id && !rowOf.has(director.id))) this.nextShot(now);
    rig.goal.yaw += director.spin * dt;
    const row = director.id ? rowOf.get(director.id) : undefined;
    if (row !== undefined) rig.follow(drawn[row * 4], drawn[row * 4 + 1] + 0.1, drawn[row * 4 + 2]);
  }

  /** Shots go to whatever is really happening: a light, a signal just made, the busiest fruit, or a flight. */
  private nextShot(now: number): void {
    const { director, universe: u, rig, drawn, rowOf, blend } = this;
    const ids = [...rowOf.keys()];
    const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
    const { goal } = rig;
    director.id = 0;
    director.spin = (Math.random() < 0.5 ? -1 : 1) * 0.05;
    director.until = now + 9000 + Math.random() * 5000;
    const crowd = u.fruit
      .map((f) => ({
        f,
        n: ids.filter(
          (id) => Math.hypot(drawn[rowOf.get(id)! * 4] - f.x, drawn[rowOf.get(id)! * 4 + 2] - f.z) < f.r + 1,
        ).length,
      }))
      .sort((x, y) => y.n - x.n)[0];
    const pulse = u.pulses.filter((p) => now - p.at < 1500 && p.signal > 2).at(-1);
    const dice = Math.random();
    const settle = (x: number, y: number, z: number, distance: number, pitch: number) => {
      rig.follow(x, y, z);
      goal.distance = distance;
      goal.pitch = pitch;
      goal.yaw += (Math.random() - 0.5) * 1.6;
    };
    if (u.signals.length && dice < 0.6)
      settle(u.signals[0].x, this.terrain.height(u.signals[0].x, u.signals[0].z), u.signals[0].z, 15, 0.42);
    else if (crowd && crowd.n > 3 && dice < 0.6)
      settle(
        crowd.f.x,
        this.terrain.height(crowd.f.x, crowd.f.z) - crowd.f.r * 0.4,
        crowd.f.z,
        8 + crowd.f.r * 2,
        0.34,
      );
    else if (pulse && dice < 0.75)
      settle(pulse.x, this.terrain.height(pulse.x, pulse.z) + 0.2, pulse.z, 6, 0.3);
    else if (dice < 0.92 && ids.length) {
      const grounded = ids.filter((id) => blend[rowOf.get(id)! * 4] < 0.1);
      director.id = pick(grounded.length ? grounded : ids);
      const r = rowOf.get(director.id)! * 4;
      settle(drawn[r], drawn[r + 1], drawn[r + 2], 4.6, 0.26);
    } else settle(0, 3, 0, 46, 0.3);
  }

  dispose(): void {
    cancelAnimationFrame(this.handle);
    this.stopListening();
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.LineSegments)) return;
      o.geometry.dispose();
      ([o.material].flat() as THREE.Material[]).forEach((m) => {
        Object.values(m).forEach((v) => v instanceof THREE.Texture && v.dispose());
        m.dispose();
      });
    });
    this.lens.dispose();
    this.renderer.dispose();
  }
}
