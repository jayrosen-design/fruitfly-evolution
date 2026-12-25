import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  signalPosition,
  TILES,
  type HumanSignal,
  type SignalSpec,
} from '../simulation/communication/signals';
import { ripeness, type Fruit, type FruitKind } from '../simulation/environment/fruit';
import { PLATFORM, type Terrain } from '../simulation/environment/terrain';
import type { ShapeName } from '../simulation/senses/shapes';
import { glyph, peel, ringTexture, softDisc, strawberrySkin } from './textures';

const lathe = (n: number, f: (t: number) => [number, number], seg = 28) =>
  new THREE.LatheGeometry(
    Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(...f(i / n))),
    seg,
  );

/** Fruit is modelled one unit in radius and up to 1.7 high, the dome the simulation lets agents walk on. */
function fruitModels(): Record<FruitKind, () => THREE.Group> {
  const pits = peel('pits');
  const speckle = peel('speckle');
  const plain = peel('plain');
  const seeds = strawberrySkin();
  const stem = new THREE.MeshStandardMaterial({ color: 0x5a4427, roughness: 0.9 });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x5d7a34, roughness: 0.7, side: THREE.DoubleSide });
  const skin = (p: THREE.MeshPhysicalMaterialParameters) =>
    new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4, ...p });
  const ball = new THREE.SphereGeometry(1, 36, 24);
  const make = (...parts: [THREE.BufferGeometry, THREE.Material, ((m: THREE.Mesh) => void)?][]) => {
    const g = new THREE.Group();
    parts.forEach(([geometry, material, place]) => {
      const m = new THREE.Mesh(geometry, material);
      m.castShadow = true;
      m.receiveShadow = true;
      place?.(m);
      g.add(m);
    });
    return g;
  };
  const calyx = (() => {
    const leaves = Array.from({ length: 7 }, (_, k) => {
      const p = new THREE.PlaneGeometry(0.2, 0.62, 2, 3).translate(0, 0.31, 0);
      const a = p.getAttribute('position');
      for (let i = 0; i < a.count; i++)
        a.setXYZ(i, a.getX(i) * (1 - a.getY(i) * 1.45), 0.05 + 0.18 * Math.sin(a.getY(i) * 4), a.getY(i));
      p.computeVertexNormals();
      return p.rotateY((k / 7) * Math.PI * 2);
    });
    return mergeGeometries(leaves);
  })();
  const bananaBody = (() => {
    const curve = new THREE.CatmullRomCurve3(
      [
        [-0.98, 0.1, 0],
        [-0.78, 0.85, 0],
        [-0.25, 1.32, 0],
        [0.35, 1.36, 0],
        [0.82, 0.92, 0],
        [1, 0.12, 0],
      ].map((v) => new THREE.Vector3(...(v as [number, number, number]))),
    );
    const g = new THREE.TubeGeometry(curve, 40, 0.3, 10);
    const p = g.getAttribute('position');
    const centre = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      curve.getPointAt(t, centre);
      const taper = 0.24 + 0.76 * Math.min(1, Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, t))) * 1.75);
      for (let j = 0; j <= 10; j++) {
        const k = i * 11 + j;
        v.fromBufferAttribute(p, k)
          .sub(centre)
          .multiplyScalar(taper * (j % 2 ? 0.93 : 1.04))
          .add(centre);
        p.setXYZ(k, v.x, v.y, v.z);
      }
    }
    g.computeVertexNormals();
    return g;
  })();
  return {
    banana: () => {
      const m = skin({ map: plain.map, color: 0xe9bf3a, roughness: 0.55, clearcoat: 0.1 });
      return make(
        ...[-0.55, 0, 0.55].map((a, k): [THREE.BufferGeometry, THREE.Material, (m: THREE.Mesh) => void] => [
          bananaBody,
          m,
          (q) => {
            q.rotation.y = a;
            q.position.set(0, k === 1 ? 0.06 : -0.06, a * 0.55);
            q.scale.setScalar(k === 1 ? 1.02 : 0.94);
          },
        ]),
      );
    },
    strawberry: () =>
      make(
        [
          lathe(22, (t) => [0.95 * Math.sin(Math.PI * t ** 0.72) ** 0.72 * (1 - 0.1 * t), 1.72 * t]),
          skin({ map: seeds, color: 0xd0202c, roughness: 0.32, clearcoat: 0.6 }),
          (m) => m.rotation.set(0.16, 0, 0.12),
        ],
        [calyx, leaf, (m) => m.position.set(0, 0.06, 0)],
      ),
    orange: () =>
      make(
        [ball, skin({ ...pits, color: 0xef7d14, roughness: 0.45 }), (m) => m.position.setY(0.72)],
        [new THREE.CylinderGeometry(0.09, 0.12, 0.05, 6), leaf, (m) => m.position.set(0.1, 1.7, 0.05)],
      ),
    apple: () =>
      make(
        [
          lathe(30, (t) => {
            const a = t * Math.PI;
            return [
              Math.sin(a) * (1 + 0.1 * Math.cos(a)),
              0.8 -
                Math.cos(a) * 0.88 -
                0.26 * Math.exp(-(((Math.PI - a) / 0.42) ** 2)) +
                0.12 * Math.exp(-((a / 0.4) ** 2)),
            ];
          }),
          skin({ ...speckle, color: 0x9dae35, roughness: 0.3, clearcoat: 0.55 }),
        ],
        [
          new THREE.CylinderGeometry(0.035, 0.05, 0.5, 6),
          stem,
          (m) => {
            m.position.set(0.05, 1.62, 0);
            m.rotation.z = -0.25;
          },
        ],
      ),
    grape: () => {
      const m = skin({ map: plain.map, color: 0x4c2350, roughness: 0.3, clearcoat: 0.5 });
      return make(
        ...(
          [
            [-0.42, 0.48, -0.26],
            [0.44, 0.46, -0.24],
            [0.02, 0.5, 0.46],
            [0, 1.16, 0],
          ] as const
        ).map((v): [THREE.BufferGeometry, THREE.Material, (q: THREE.Mesh) => void] => [
          ball,
          m,
          (q) => {
            q.position.set(v[0], v[1], v[2]);
            q.scale.set(0.5, 0.56, 0.5);
          },
        ]),
      );
    },
    drop: () =>
      make([
        new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshPhysicalMaterial({
          color: 0xe8f4f6,
          transparent: true,
          opacity: 0.5,
          roughness: 0.02,
          clearcoat: 1,
          envMapIntensity: 2.4,
        }),
        (m) => {
          m.scale.y = 1.2;
          m.castShadow = false;
        },
      ]),
  };
}

const ROT = new THREE.Color(0x3b2616);

/** A flat patch that follows the ground. */
class Drape {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry>;
  constructor(
    readonly half: number,
    seg: number,
    material: THREE.Material,
  ) {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(half * 2, half * 2, seg, seg).rotateX(-Math.PI / 2),
      material,
    );
    this.mesh.frustumCulled = false;
  }
  lay(t: Terrain, x: number, z: number, lift: number): void {
    const p = this.mesh.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, t.height(x + p.getX(i), z + p.getZ(i)) + lift);
    p.needsUpdate = true;
    this.mesh.position.set(x, 0, z);
  }
}

const FLASH_CYCLE = 2.4;
/** How bright a signal is at a moment: steady, or that many flashes in each cycle. */
const flashing = (spec: SignalSpec, t: number) => {
  if (!spec.flashes) return 1;
  const q = (t % FLASH_CYCLE) / 0.42;
  return q < spec.flashes && q % 1 < 0.55 ? 1.25 : 0.12;
};

class Projection {
  readonly shape: Drape;
  readonly glow: Drape;
  readonly beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private at: [number, number] = [1e9, 0];

  constructor(
    readonly signal: Pick<HumanSignal, 'spec' | 'x' | 'z' | 'born'>,
    map: THREE.Texture,
    soft: THREE.Texture,
  ) {
    const { spec } = signal;
    const c = new THREE.Color().setHSL(spec.hue / 360, spec.sat, spec.light);
    const material = (m: THREE.Texture, opacity: number) =>
      new THREE.MeshBasicMaterial({
        map: m,
        color: c,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
    this.shape = new Drape(spec.size * 1.45, 18, material(map, 1));
    this.glow = new Drape(spec.size * 3.2, 14, material(soft, 0.35));
    const cone = new THREE.CylinderGeometry(0.12, spec.size, 1, 24, 1, true).translate(0, 0.5, 0);
    const k = new Float32Array(cone.getAttribute('position').count * 3);
    for (let i = 0; i < k.length / 3; i++)
      k.fill(cone.getAttribute('position').getY(i) > 0.5 ? 0.02 : 0.5, i * 3, i * 3 + 3);
    cone.setAttribute('color', new THREE.BufferAttribute(k, 3));
    this.beam = new THREE.Mesh(
      cone,
      new THREE.MeshBasicMaterial({
        color: c,
        vertexColors: true,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    [this.shape.mesh, this.glow.mesh, this.beam].forEach((m, i) => (m.renderOrder = 3 + i));
  }

  update(t: Terrain, time: number, clock: number): number {
    const [x, z] = signalPosition(this.signal as HumanSignal, time);
    if (Math.abs(x - this.at[0]) + Math.abs(z - this.at[1]) > 0.02) {
      this.shape.lay(t, x, z, 0.07);
      this.glow.lay(t, x, z, 0.05);
      this.beam.position.set(x, t.height(x, z), z);
      this.beam.scale.y = t.cfg.height + 1.2 - this.beam.position.y;
      this.at = [x, z];
    }
    const f = flashing(this.signal.spec, clock);
    (this.shape.mesh.material as THREE.MeshBasicMaterial).opacity = f;
    (this.glow.mesh.material as THREE.MeshBasicMaterial).opacity = 0.35 * f;
    this.beam.material.opacity = 0.11 * f;
    return f;
  }

  dispose(): void {
    [this.shape.mesh, this.glow.mesh, this.beam].forEach((m) => {
      m.removeFromParent();
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
  }
}

export type FieldView = 'none' | 'chemistry' | 'occupancy';

/** Fruit, eggs, human lights, the communication tiles, pulses and the scientific overlays. */
export class Things {
  readonly group = new THREE.Group();
  private readonly models = fruitModels();
  private readonly fruit = new Map<
    number,
    { group: THREE.Group; kind: FruitKind; base: { m: THREE.MeshStandardMaterial; c: THREE.Color }[] }
  >();
  private readonly glyphs = new Map<ShapeName, THREE.Texture>();
  private readonly soft = softDisc();
  private readonly lights = new Map<number, Projection>();
  private readonly lamps: THREE.PointLight[];
  private readonly tiles: { face: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial }[] = [];
  private readonly eggs: THREE.InstancedMesh;
  private readonly rings: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly overlay: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private overlayTexture: THREE.DataTexture | null = null;
  private readonly rain: THREE.LineSegments;
  private ghost: { key: string; p: Projection } | null = null;

  constructor(readonly terrain: Terrain) {
    const { cfg } = terrain;
    this.eggs = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.055, 8, 6).scale(1.7, 0.75, 0.8),
      new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.35 }),
      800,
    );
    this.eggs.frustumCulled = false;
    this.eggs.count = 0;
    this.rings = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: ringTexture(),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      160,
    );
    this.rings.frustumCulled = false;
    this.rings.count = 0;
    this.rings.renderOrder = 5;
    this.group.add(this.eggs, this.rings);
    this.lamps = Array.from({ length: 2 }, () => {
      const l = new THREE.PointLight(0xffffff, 0, 16, 1.6);
      this.group.add(l);
      return l;
    });
    if (cfg.platform) this.platform();

    const g = new THREE.PlaneGeometry(cfg.width, cfg.depth, cfg.width * 2, cfg.depth * 2).rotateX(
      -Math.PI / 2,
    );
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, terrain.height(p.getX(i), p.getZ(i)) + 0.12);
    this.overlay = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { map: { value: null }, mode: { value: 0 }, strength: { value: 1 } },
        vertexShader:
          'varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D map; uniform float mode, strength; varying vec2 vUv;
          void main(){
            vec4 t = texture2D(map, vUv);
            vec3 c; float a;
            if (mode < 0.5) {
              vec4 s = 1.0 - exp(-t * vec4(0.55, 1.6, 1.6, 1.6));
              c = s.x * vec3(0.93, 0.6, 0.2) + s.y * vec3(0.24, 0.72, 0.88) + s.z * vec3(0.66, 0.48, 0.9) + s.w * vec3(0.46, 0.76, 0.34);
              float sum = s.x + s.y + s.z + s.w;
              c /= max(sum, 0.001); a = min(0.72, sum * 0.62);
              a *= 0.82 + 0.18 * smoothstep(0.42, 0.5, abs(fract(sum * 7.0) - 0.5));
            } else {
              float v = clamp(t.x, 0.0, 1.0);
              c = mix(vec3(0.05, 0.22, 0.3), mix(vec3(0.17, 0.61, 0.78), vec3(1.0, 0.9, 0.7), smoothstep(0.55, 1.0, v)), smoothstep(0.0, 0.6, v));
              a = smoothstep(0.02, 0.5, v) * 0.75;
            }
            gl_FragColor = vec4(c, a * strength);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.overlay.renderOrder = 2;
    this.overlay.visible = false;
    this.group.add(this.overlay);

    const drops: number[] = [];
    for (let i = 0; i < 420 * Math.min(4, (cfg.width * cfg.depth) / 1040); i++) {
      const [x, y, z] = [
        (Math.random() - 0.5) * cfg.width,
        Math.random() * cfg.height,
        (Math.random() - 0.5) * cfg.depth,
      ];
      drops.push(x, y, z, x + 0.03, y - 0.7, z);
    }
    const r = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(drops, 3));
    this.rain = new THREE.LineSegments(
      r,
      new THREE.LineBasicMaterial({ color: 0xbfd6dc, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    this.rain.visible = false;
    this.group.add(this.rain);
  }

  private glyphOf(shape: ShapeName): THREE.Texture {
    if (!this.glyphs.has(shape)) this.glyphs.set(shape, glyph(shape));
    return this.glyphs.get(shape)!;
  }

  private platform(): void {
    const { platform: p } = this.terrain;
    const slab = new THREE.MeshPhysicalMaterial({
      color: 0x14161a,
      roughness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      metalness: 0.2,
    });
    const brass = new THREE.MeshStandardMaterial({ color: 0xa27a42, roughness: 0.35, metalness: 0.95 });
    const { half } = PLATFORM;
    const add = (sx: number, sy: number, sz: number, y: number, m: THREE.Material) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
      b.position.set(p.x, y, p.z);
      b.castShadow = true;
      b.receiveShadow = true;
      this.group.add(b);
    };
    add(half * 2, 1.6, half * 2, p.y - 0.82, slab);
    add(half * 2 + 0.14, 0.09, half * 2 + 0.14, p.y - 0.12, brass);
    TILES.forEach((t, i) => {
      const [x, z] = this.terrain.tilePosition(i);
      const c = new THREE.Color().setHSL(t.hue / 360, 0.75, 0.56);
      const well = new THREE.Mesh(
        new THREE.BoxGeometry(PLATFORM.tile * 2, 0.05, PLATFORM.tile * 2),
        new THREE.MeshPhysicalMaterial({ color: 0x23262b, roughness: 0.25, clearcoat: 0.6 }),
      );
      well.position.set(x, p.y, z);
      well.receiveShadow = true;
      const face = new THREE.MeshBasicMaterial({
        map: this.glyphOf(t.shape),
        color: c,
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12).rotateX(-Math.PI / 2), face);
      f.position.set(x, p.y + 0.045, z);
      f.renderOrder = 3;
      const halo = new THREE.MeshBasicMaterial({
        map: this.soft,
        color: c,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const h = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), halo);
      h.position.set(x, p.y + 0.06, z);
      h.renderOrder = 4;
      this.group.add(well, f, h);
      this.tiles.push({ face, halo });
    });
  }

  setFruit(list: Fruit[]): void {
    const present = new Set(list.map((f) => f.id));
    this.fruit.forEach((f, id) => {
      if (present.has(id)) return;
      f.group.removeFromParent();
      f.base.forEach(({ m }) => m.dispose());
      this.fruit.delete(id);
    });
    list.forEach((f) => {
      let held = this.fruit.get(f.id);
      if (!held) {
        const group = this.models[f.kind]();
        const seen = new Map<THREE.Material, THREE.MeshStandardMaterial>();
        group.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          const own =
            seen.get(o.material as THREE.Material) ?? (o.material as THREE.MeshStandardMaterial).clone();
          seen.set(o.material as THREE.Material, own);
          o.material = own;
        });
        held = { group, kind: f.kind, base: [...seen.values()].map((m) => ({ m, c: m.color.clone() })) };
        // Some apples ripen yellow and some blush.
        if (f.kind === 'apple')
          held.base[0].c.lerp(
            new THREE.Color(f.id % 3 ? 0xc8a53a : 0xb4553a),
            0.15 + ((f.id * 0.618) % 1) * 0.4,
          );
        this.fruit.set(f.id, held);
        this.group.add(group);
        group.rotation.y = f.turn;
      }
      const rot = f.kind === 'drop' ? 0 : ripeness(f);
      const decay = THREE.MathUtils.smoothstep(rot, 0.45, 1);
      const left =
        f.kind === 'drop' ? Math.cbrt(f.mass / f.mass0) : 0.72 + 0.28 * Math.cbrt(f.mass / f.mass0);
      held.group.position.set(f.x, this.terrain.sample(this.terrain.base, f.x, f.z) - 0.05, f.z);
      held.group.scale.set(
        f.r * (1 + 0.08 * decay),
        f.r * left * (1 - 0.34 * decay),
        f.r * (1 + 0.08 * decay),
      );
      held.base.forEach(({ m, c }) => {
        m.color.copy(c).lerp(ROT, decay * 0.82);
        if (f.kind !== 'drop') m.roughness = 0.4 + 0.5 * decay;
      });
    });
  }

  setEggs(list: { x: number; z: number }[]): void {
    const m = new THREE.Matrix4();
    this.eggs.count = Math.min(800, list.length);
    for (let i = 0; i < this.eggs.count; i++) {
      const e = list[i];
      m.makeRotationY(i * 2.4).setPosition(e.x, this.terrain.height(e.x, e.z) + 0.04, e.z);
      this.eggs.setMatrixAt(i, m);
    }
    this.eggs.instanceMatrix.needsUpdate = true;
  }

  /** The light the human is about to project, shown faintly under the pointer. */
  preview(spec: SignalSpec | null, x: number, z: number): void {
    const key = spec ? JSON.stringify(spec) : '';
    if (this.ghost && this.ghost.key !== key) {
      this.ghost.p.dispose();
      this.ghost = null;
    }
    if (!spec) return;
    if (!this.ghost) {
      this.ghost = {
        key,
        p: new Projection(
          { spec: { ...spec, motion: 'still' }, x, z, born: 0 },
          this.glyphOf(spec.shape),
          this.soft,
        ),
      };
      this.group.add(this.ghost.p.shape.mesh);
    }
    this.ghost.p.signal.x = x;
    this.ghost.p.signal.z = z;
  }

  setOverlay(view: FieldView, data: Float32Array | null, nx: number, nz: number): void {
    this.overlay.visible = view !== 'none' && !!data;
    if (!data || view === 'none') return;
    const n = nx * nz;
    if (!this.overlayTexture || this.overlayTexture.image.width !== nx) {
      this.overlayTexture?.dispose();
      this.overlayTexture = new THREE.DataTexture(
        new Uint16Array(n * 4),
        nx,
        nz,
        THREE.RGBAFormat,
        THREE.HalfFloatType,
      );
      this.overlayTexture.magFilter = THREE.LinearFilter;
      this.overlayTexture.minFilter = THREE.LinearFilter;
      this.overlay.material.uniforms.map.value = this.overlayTexture;
    }
    const out = this.overlayTexture.image.data as unknown as Uint16Array;
    const half = THREE.DataUtils.toHalfFloat;
    if (view === 'chemistry')
      for (let k = 0; k < n; k++)
        for (let c = 0; c < 4; c++) out[k * 4 + c] = half(Math.min(60, data[c * n + k]));
    else {
      const top = Math.max(1, ...data);
      for (let k = 0; k < n; k++) out[k * 4] = half(Math.sqrt(data[k] / top));
    }
    this.overlay.material.uniforms.mode.value = view === 'chemistry' ? 0 : 1;
    this.overlayTexture.needsUpdate = true;
  }

  update(
    time: number,
    clock: number,
    signals: HumanSignal[],
    tiles: ArrayLike<number>,
    pulses: { x: number; z: number; signal: number; at: number }[],
    rain: boolean,
    dt: number,
  ): void {
    const live = new Set(signals.map((s) => s.id));
    this.lights.forEach((p, id) => {
      if (live.has(id)) return;
      p.dispose();
      this.lights.delete(id);
    });
    this.lamps.forEach((l) => (l.intensity *= 0.8));
    signals.forEach((s, k) => {
      let p = this.lights.get(s.id);
      if (!p) {
        p = new Projection(s, this.glyphOf(s.spec.shape), this.soft);
        this.lights.set(s.id, p);
        this.group.add(p.shape.mesh, p.glow.mesh, p.beam);
      }
      const f = p.update(this.terrain, time, clock);
      const lamp = this.lamps[k];
      if (!lamp) return;
      lamp.color.setHSL(s.spec.hue / 360, s.spec.sat, s.spec.light);
      lamp.position.set(p.beam.position.x, p.beam.position.y + 2.2, p.beam.position.z);
      lamp.intensity = 26 * f;
    });
    if (this.ghost) {
      this.ghost.p.update(this.terrain, 0, clock);
      (this.ghost.p.shape.mesh.material as THREE.MeshBasicMaterial).opacity *= 0.45;
    }
    this.tiles.forEach(({ face, halo }, i) => {
      const on = tiles[i] > 0 ? 1 : 0;
      face.opacity += ((on ? 1.6 : 0.34) - face.opacity) * 0.2;
      halo.opacity += (on * 0.5 - halo.opacity) * 0.15;
    });

    // One ring for each vibration pulse an agent made; chemicals show as a single slow bloom.
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    const now = performance.now();
    let n = 0;
    for (let k = pulses.length - 1; k >= 0 && n < 156; k--) {
      const q = pulses[k];
      const age = (now - q.at) / 1000;
      if (age > 1.7) continue;
      const count = q.signal >= 3 && q.signal < 7 ? q.signal - 2 : 1;
      const y = this.terrain.height(q.x, q.z) + 0.12;
      for (let r = 0; r < count && n < 160; r++) {
        const a = (age - r * 0.16) / 0.9;
        if (a <= 0 || a >= 1) continue;
        const s = q.signal === 7 ? 1.6 * a + 0.4 : 0.3 + a * 2.4;
        m.makeScale(s, 1, s).setPosition(q.x, y, q.z);
        this.rings.setMatrixAt(n, m);
        if (q.signal < 3) c.setHSL([0.54, 0.73, 0.28][q.signal], 0.6, 0.45);
        else c.setRGB(0.95, 0.74, 0.42);
        this.rings.setColorAt(n, c.multiplyScalar((1 - a) * 0.55));
        n++;
      }
    }
    this.rings.count = n;
    if (n) {
      this.rings.instanceMatrix.needsUpdate = true;
      this.rings.instanceColor!.needsUpdate = true;
    }

    this.rain.visible = rain;
    if (rain) {
      const p = this.rain.geometry.getAttribute('position');
      const { height, width, depth } = this.terrain.cfg;
      for (let i = 0; i < p.count; i += 2) {
        let y = p.getY(i) - 34 * dt;
        if (y < 0.5) {
          y = height;
          p.setX(i, (Math.random() - 0.5) * width);
          p.setZ(i, (Math.random() - 0.5) * depth);
        }
        p.setY(i, y);
        p.setXYZ(i + 1, p.getX(i) + 0.03, y - 0.7, p.getZ(i));
      }
      p.needsUpdate = true;
    }
  }
}
