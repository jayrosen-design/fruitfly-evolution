import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wing } from './textures';

/** Drawn length in centimetres. A real fruit fly is about 0.25 cm, so they are shown at three times life size. */
export const FLY_LENGTH = 0.8;

type V3 = [number, number, number];
const THORAX: V3 = [0.7, 0.42, 0.18];
const ABDOMEN: V3 = [0.78, 0.55, 0.26];
const BAND: V3 = [0.13, 0.075, 0.04];
const EYE: V3 = [0.62, 0.05, 0.03];
const LEG: V3 = [0.58, 0.36, 0.17];

/** Give a shape its colour, its moving part and the hinge that part turns on. */
function part(
  g: THREE.BufferGeometry,
  id: number,
  hinge: V3,
  gloss: number,
  colour: (p: THREE.Vector3) => V3,
): THREE.BufferGeometry {
  const pos = g.getAttribute('position');
  const n = pos.count;
  const c = new Float32Array(n * 3);
  const h = new Float32Array(n * 4);
  const s = new Float32Array(n);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i);
    c.set(colour(v), i * 3);
    h.set([...hinge, id], i * 4);
    s[i] = gloss;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aHinge', new THREE.BufferAttribute(h, 4));
  g.setAttribute('aGloss', new THREE.BufferAttribute(s, 1));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}

function ellipsoid(at: V3, size: V3, detail: number): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1, detail * 2, detail).scale(...size).translate(...at);
}

function limb(a: V3, b: V3, r0: number, r1: number, sides: number): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const d = to.clone().sub(from);
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), sides, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const m = from.add(to).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
}

/** Hip and resting foot of the three legs on one side: the stance of Fruit Fly Lingo's walker. */
const LEGS: { hip: V3; knee: V3; ankle: V3; foot: V3 }[] = [
  { hip: [0.12, 0.13, 0.06], knee: [0.23, 0.23, 0.14], ankle: [0.31, 0.06, 0.2], foot: [0.38, 0, 0.23] },
  { hip: [0.03, 0.12, 0.08], knee: [0.05, 0.25, 0.23], ankle: [0.04, 0.07, 0.36], foot: [0.06, 0, 0.44] },
  { hip: [-0.06, 0.13, 0.07], knee: [-0.17, 0.25, 0.2], ankle: [-0.33, 0.07, 0.29], foot: [-0.42, 0, 0.33] },
];

function body(detail: number): THREE.BufferGeometry {
  const o: V3 = [0, 0, 0];
  const parts: THREE.BufferGeometry[] = [
    part(ellipsoid([0.03, 0.2, 0], [0.165, 0.135, 0.13], detail), 0, o, 0.45, (p) => {
      const stripe = p.y > 0.26 && Math.abs(Math.abs(p.z) - 0.035) < 0.018 ? 0.6 : 1;
      return THORAX.map((v) => v * stripe) as V3;
    }),
    part(ellipsoid([-0.29, 0.17, 0], [0.235, 0.125, 0.135], detail + 2), 0, o, 0.5, (p) => {
      const t = (-0.05 - p.x) / 0.47;
      const banded = t > 0.8 || (p.y > 0.13 && (t * 5.2) % 1 > 0.62);
      return banded ? BAND : p.y < 0.12 ? [0.86, 0.7, 0.45] : ABDOMEN;
    }),
    part(ellipsoid([0.215, 0.205, 0], [0.085, 0.1, 0.115], detail), 0, o, 0.4, () => [0.66, 0.42, 0.2]),
    ...[-1, 1].map((s) =>
      part(ellipsoid([0.225, 0.22, s * 0.082], [0.07, 0.092, 0.058], detail), 9, o, 0.95, () => EYE),
    ),
  ];
  if (detail > 6) {
    parts.push(
      part(ellipsoid([-0.115, 0.25, 0], [0.05, 0.03, 0.055], 5), 0, o, 0.45, () => THORAX),
      part(limb([0.27, 0.15, 0], [0.285, 0.07, 0], 0.024, 0.016, 6), 8, [0.27, 0.15, 0], 0.4, () => [
        0.5, 0.3, 0.15,
      ]),
      part(ellipsoid([0.29, 0.062, 0], [0.032, 0.014, 0.026], 5), 8, [0.27, 0.15, 0], 0.4, () => [
        0.42, 0.24, 0.12,
      ]),
      ...[-1, 1].flatMap((s) => [
        part(limb([0.29, 0.235, s * 0.022], [0.33, 0.215, s * 0.035], 0.012, 0.015, 5), 0, o, 0.4, () => [
          0.62, 0.38, 0.16,
        ]),
        part(limb([0.325, 0.22, s * 0.034], [0.385, 0.26, s * 0.07], 0.004, 0.001, 3), 0, o, 0.3, () => BAND),
        part(ellipsoid([-0.04, 0.19, s * 0.14], [0.014, 0.012, 0.022], 4), 0, o, 0.4, () => [0.9, 0.82, 0.6]),
      ]),
    );
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const x = 0.02 + 0.1 * Math.cos(a);
      const z = 0.075 * Math.sin(a);
      parts.push(part(limb([x, 0.3, z], [x - 0.05, 0.37, z * 1.35], 0.004, 0.001, 3), 0, o, 0.2, () => BAND));
    }
  }
  const sides = detail > 6 ? 6 : 3;
  [-1, 1].forEach((side, s) =>
    LEGS.forEach((l, k) => {
      const f = (p: V3): V3 => [p[0], p[1], p[2] * side];
      const id = 1 + s * 3 + k;
      const dark: V3 = LEG.map((v) => v * 0.7) as V3;
      parts.push(
        part(limb(f(l.hip), f(l.knee), 0.022, 0.015, sides), id, f(l.hip), 0.4, () => LEG),
        part(limb(f(l.knee), f(l.ankle), 0.014, 0.009, sides), id, f(l.hip), 0.4, () => LEG),
        part(limb(f(l.ankle), f(l.foot), 0.009, 0.006, sides), id, f(l.hip), 0.3, () => dark),
      );
    }),
  );
  return mergeGeometries(parts);
}

/** Two wings. Each is drawn three times so that a beating wing leaves a blur; at rest the copies vanish. */
function wings(detail: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  [-1, 1].forEach((side) => {
    for (let ghost = 0; ghost < 3; ghost++) {
      const g = new THREE.PlaneGeometry(0.66, 0.27, detail, Math.max(1, detail >> 1));
      const pos = g.getAttribute('position');
      const h = new Float32Array(pos.count * 4);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) + 0.33;
        const w = pos.getY(i);
        // Flat in x and z with the hinge at the origin, slightly cambered.
        pos.setXYZ(i, x, 0.018 * Math.sin(x * 4.5) - w * w * 0.35, w);
        h.set([side, ghost, 0, 0], i * 4);
      }
      g.setAttribute('aHinge', new THREE.BufferAttribute(h, 4));
      g.computeVertexNormals();
      parts.push(g.toNonIndexed());
    }
  });
  return mergeGeometries(parts);
}

const COMMON = /* glsl */ `
attribute vec4 iPos;   // x, y, z, length
attribute vec4 iRot;   // heading, pitch, gait, seed
attribute vec4 iState; // flight 0-1, feeding 0-1, resting 0-1, singing 0-1
attribute vec4 iLook;  // tint, brightness, unused, unused
attribute vec4 aHinge;
uniform float uTime;
vec3 place(vec3 p) {
  float cp = cos(iRot.y), sp = sin(iRot.y);
  p = vec3(cp * p.x - sp * p.y, sp * p.x + cp * p.y, p.z);
  float c = cos(iRot.x), s = sin(iRot.x);
  return vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z);
}`;

const BODY_MOVE = /* glsl */ `
vec3 pose(vec3 p) {
  float id = aHinge.w;
  if (id > 0.5 && id < 6.5) {
    vec3 q = p - aHinge.xyz;
    float side = sign(aHinge.z);
    float k = mod(id - 1.0, 3.0);
    // Alternating tripod: front and hind of one side move with the middle of the other.
    float ph = iRot.z + (mod(k + step(0.0, side), 2.0) > 0.5 ? 3.14159 : 0.0);
    float reach = length(q.xz);
    float walk = 1.0 - iState.x;
    float swing = cos(ph) * 0.34 * walk;
    float c = cos(swing), s = sin(swing);
    q.xz = vec2(c * q.x - s * q.z, s * q.x + c * q.z);
    q.y += max(0.0, -sin(ph)) * 0.16 * reach * walk;
    // In flight the legs hang and trail.
    q = mix(q, vec3(q.x * 0.55 - 0.1, q.y * 0.9 - 0.05, q.z * 0.42), iState.x);
    p = q + aHinge.xyz;
  } else if (id > 7.5 && id < 8.5) {
    p.y = mix(mix(p.y, aHinge.y, 0.55), p.y - 0.05, iState.y);
  }
  float breathe = p.x < -0.08 ? 0.012 * sin(uTime * 3.0 + iRot.w * 6.28) : 0.0;
  p.y += breathe;
  if (id < 0.5 || id > 6.5) p.y -= 0.035 * iState.z + 0.02 * iState.y;
  return p;
}`;

const WING_MOVE = /* glsl */ `
vec3 pose(vec3 p) {
  float side = aHinge.x, ghost = aHinge.y;
  float beat = uTime * 95.0 + iRot.w * 40.0 + ghost * 2.1;
  float fly = iState.x;
  float sing = iState.w * step(0.0, side);
  if (ghost > 0.5 && fly < 0.05 && sing < 0.05) return vec3(0.0);
  // At rest the wings lie back over the abdomen; the membrane's leading edge faces outward.
  float sweep = mix(0.17, 1.45, max(fly, sing));
  float flap = fly * sin(beat) * 1.05 + sing * sin(beat * 2.0) * 0.18;
  vec3 q = vec3(p.x, p.y, -p.z);
  float cr = cos(flap * 0.45 * fly), sr = sin(flap * 0.45 * fly);
  q = vec3(q.x, cr * q.y - sr * q.z, sr * q.y + cr * q.z);
  float cf = cos(flap), sf = sin(flap);
  q = vec3(cf * q.x - sf * q.y, sf * q.x + cf * q.y, q.z);
  float c = cos(sweep), s = sin(sweep);
  q = vec3(-(c * q.x - s * q.z), q.y, s * q.x + c * q.z);
  q.z *= side;
  return q + vec3(-0.02, 0.305 + 0.006 * side * (1.0 - fly) - 0.035 * iState.z, 0.062 * side);
}`;

function hook(
  material: THREE.Material,
  move: string,
  clock: { value: number },
  fragment: (s: string) => string,
  varyings = '',
): void {
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON}\n${varyings}\n${move}`)
      .replace(
        '#include <beginnormal_vertex>',
        `vec3 posed = pose(position);\nvec3 objectNormal = place(pose(position + normal * 0.004) - posed);\nobjectNormal = normalize(objectNormal + 1e-6);`,
      )
      .replace('#include <begin_vertex>', `vec3 transformed = place(posed) * iPos.w + iPos.xyz;\nLOCAL`);
    s.fragmentShader = fragment(s.fragmentShader);
  };
}

/** Instance data for one level of detail. The body and the wings share it. */
class Swarm {
  readonly pos: THREE.InstancedBufferAttribute;
  readonly rot: THREE.InstancedBufferAttribute;
  readonly state: THREE.InstancedBufferAttribute;
  readonly look: THREE.InstancedBufferAttribute;
  readonly meshes: THREE.Mesh[];
  count = 0;

  constructor(cap: number, geometry: THREE.BufferGeometry[], materials: THREE.Material[]) {
    const make = () =>
      new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(
        THREE.DynamicDrawUsage,
      ) as THREE.InstancedBufferAttribute;
    this.pos = make();
    this.rot = make();
    this.state = make();
    this.look = make();
    this.meshes = geometry.map((g, k) => {
      const q = new THREE.InstancedBufferGeometry();
      q.index = g.index;
      Object.entries(g.attributes).forEach(([name, a]) => q.setAttribute(name, a));
      q.setAttribute('iPos', this.pos);
      q.setAttribute('iRot', this.rot);
      q.setAttribute('iState', this.state);
      q.setAttribute('iLook', this.look);
      const mesh = new THREE.Mesh(q, materials[k]);
      mesh.frustumCulled = false;
      return mesh;
    });
  }

  commit(): void {
    [this.pos, this.rot, this.state, this.look].forEach((a) => {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * 4);
      a.needsUpdate = true;
    });
    this.meshes.forEach((m) => {
      (m.geometry as THREE.InstancedBufferGeometry).instanceCount = this.count;
      m.visible = this.count > 0;
    });
  }
}

export interface FlyPose {
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  gait: number;
  seed: number;
  flight: number;
  feeding: number;
  resting: number;
  singing: number;
  tint: number;
  bright: number;
}

/** Every fly in one terrarium: a detailed swarm near the camera and a plain one beyond. */
export class Flies {
  readonly group = new THREE.Group();
  readonly clock = { value: 0 };
  private readonly near: Swarm;
  private readonly far: Swarm;

  constructor(
    cap: number,
    private readonly nearCap: number,
  ) {
    const bodyMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0 });
    hook(
      bodyMaterial,
      `${BODY_MOVE}`,
      this.clock,
      (s) =>
        s
          .replace(
            '#include <common>',
            '#include <common>\nvarying float vGloss; varying vec3 vLocal; varying vec2 vTint;',
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
          diffuseColor.rgb *= mix(vec3(0.4, 0.33, 0.29), vec3(0.86, 0.72, 0.55), vTint.x) * vTint.y;`,
          )
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.72, 0.16, vGloss);')
          // Facets: a fine hexagonal sparkle over the compound eyes.
          .replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
          if (vGloss > 0.9) {
            vec2 h = vLocal.xy * 95.0; vec2 a = mod(h, vec2(1.0, 1.732)) - vec2(0.5, 0.866); vec2 b = mod(h - vec2(0.5, 0.866), vec2(1.0, 1.732)) - vec2(0.5, 0.866);
            float d = min(length(a), length(b));
            diffuseColor.rgb *= 0.72 + 0.5 * smoothstep(0.5, 0.2, d);
          }`,
          ),
      'attribute float aGloss; varying float vGloss; varying vec3 vLocal; varying vec2 vTint;',
    );
    const wingMap = wing();
    const wingMaterial = new THREE.MeshStandardMaterial({
      map: wingMap,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 0.22,
      metalness: 0,
      envMapIntensity: 1.6,
    });
    hook(
      wingMaterial,
      WING_MOVE,
      this.clock,
      (s) =>
        s.replace('#include <common>', '#include <common>\nvarying float vBlur;').replace(
          '#include <opaque_fragment>',
          `
          float facing = abs(dot(normalize(normal), normalize(vViewPosition)));
          // Thin-film interference: path length grows toward the tip and with viewing angle.
          float path = 1.15 + 0.9 * vMapUv.x + 0.45 * sin(vMapUv.y * 7.0);
          vec3 film = 0.5 + 0.5 * cos(6.2832 * (path * (0.6 + 0.4 * facing) * vec3(1.0, 1.22, 1.5) + vec3(0.0, 0.33, 0.62)));
          float rim = pow(1.0 - facing, 2.0);
          outgoingLight = outgoingLight * 0.55 + film * (0.03 + 0.5 * rim) * dot(outgoingLight + 0.02, vec3(0.7));
          diffuseColor.a = clamp(diffuseColor.a * (0.62 + 0.5 * rim) * mix(1.0, 0.3, vBlur), 0.0, 0.92);
          #include <opaque_fragment>`,
        ),
      'varying float vBlur;',
    );
    this.near = new Swarm(nearCap, [body(10), wings(6)], [bodyMaterial, wingMaterial]);
    this.far = new Swarm(cap, [body(4), wings(1)], [bodyMaterial, wingMaterial]);
    [bodyMaterial, wingMaterial].forEach((m, k) => {
      const inner = m.onBeforeCompile;
      m.onBeforeCompile = (s, r) => {
        inner.call(m, s, r);
        s.vertexShader = s.vertexShader.replace(
          'LOCAL',
          k ? 'vBlur = max(iState.x, iState.w);' : 'vGloss = aGloss; vLocal = position; vTint = iLook.xy;',
        );
      };
    });
    [this.near, this.far].forEach((s) =>
      s.meshes.forEach((m, k) => {
        m.renderOrder = k ? 6 : 0;
        this.group.add(m);
      }),
    );
  }

  begin(): void {
    this.near.count = 0;
    this.far.count = 0;
  }

  add(p: FlyPose, close: boolean): void {
    const s = close && this.near.count < this.nearCap ? this.near : this.far;
    const o = s.count++ * 4;
    const [a, b, c, d] = [s.pos.array, s.rot.array, s.state.array, s.look.array];
    a[o] = p.x;
    a[o + 1] = p.y;
    a[o + 2] = p.z;
    a[o + 3] = FLY_LENGTH;
    b[o] = p.heading;
    b[o + 1] = p.pitch;
    b[o + 2] = p.gait;
    b[o + 3] = p.seed;
    c[o] = p.flight;
    c[o + 1] = p.feeding;
    c[o + 2] = p.resting;
    c[o + 3] = p.singing;
    d[o] = p.tint;
    d[o + 1] = p.bright;
  }

  commit(time: number): void {
    this.clock.value = time;
    this.near.commit();
    this.far.commit();
  }
}
