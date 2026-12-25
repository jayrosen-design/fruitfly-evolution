import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CELL, PLATFORM, type Terrain } from '../simulation/environment/terrain';
import { Rng } from '../simulation/rng';
import { bark, condensation, leafShape, noiseField, soil, stone } from './textures';

export interface Detail {
  grass: number;
  moss: number;
  ferns: number;
  leaves: number;
  shadows: boolean;
}

/** Sway for anything rooted in the ground: more at the tip, none at the root. */
function sway(m: THREE.Material, clock: { value: number }, amount: number): void {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float phase = instanceMatrix[3][0] * 0.6 + instanceMatrix[3][2] * 0.8;
        transformed.x += sin(uTime * 0.9 + phase) * ${amount.toFixed(3)} * position.y * position.y;
        transformed.z += cos(uTime * 0.7 + phase) * ${(amount * 0.6).toFixed(3)} * position.y * position.y;
      #endif`,
      );
  };
}

function blade(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(0.07, 1, 1, 5).translate(0, 0.5, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setX(i, p.getX(i) * (1 - y * 0.92));
    p.setZ(i, 0.42 * y * y);
  }
  g.computeVertexNormals();
  return g;
}

/** One fern frond, a unit long, arching out along +z. */
function frond(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const at = (t: number): [number, number] => [0.62 * Math.sin(t * 2.1) * (1 - 0.18 * t), 0.86 * t ** 1.25];
  for (let k = 1; k < 17; k++) {
    const t = k / 17;
    const [y, z] = at(t);
    const len = 0.3 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.12)) ** 0.8;
    [-1, 1].forEach((s) => {
      const leaf = new THREE.PlaneGeometry(len, 0.062, 3, 1).translate(len / 2, 0, 0);
      const p = leaf.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) / len;
        p.setXYZ(i, s * p.getX(i), y - 0.16 * len * u * u, z + p.getY(i) * (1 - u * 0.85) + 0.1 * p.getX(i));
      }
      if (s < 0) leaf.setIndex([...leaf.index!.array].reverse());
      leaf.computeVertexNormals();
      parts.push(leaf);
    });
  }
  const rib = new THREE.PlaneGeometry(0.018, 1, 1, 10);
  const p = rib.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [y, z] = at(p.getY(i) + 0.5);
    p.setXYZ(i, p.getX(i), y + 0.004, z);
  }
  rib.computeVertexNormals();
  parts.push(rib);
  return mergeGeometries(parts);
}

function broadLeaf(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(0.42, 1, 4, 8).translate(0, 0.5, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    p.setXYZ(i, x, y * (1 - 0.32 * y), 0.55 * y * y - Math.abs(x) * 0.35 * (1 - y * 0.5));
  }
  g.computeVertexNormals();
  return g;
}

/** Sphere pushed in and out by smooth noise. */
function lump(seed: number, detail: number, rough: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, detail * 2, detail);
  const rng = new Rng(seed);
  const waves = Array.from(
    { length: 9 },
    () => [rng.sym() * 4, rng.sym() * 4, rng.sym() * 4, rng.next() * 6.28] as const,
  );
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const d = waves.reduce((s, [a, b, c, o]) => s + Math.sin(a * x + b * y + c * z + o), 0) / 9;
    p.setXYZ(i, x * (1 + d * rough), y * (1 + d * rough * 0.7), z * (1 + d * rough));
  }
  g.computeVertexNormals();
  return g;
}

const tint = (m: THREE.InstancedMesh, i: number, h: number, s: number, l: number) =>
  m.setColorAt(i, new THREE.Color().setHSL(h, s, l));

/** Everything that does not move: ground, stones, plants, glass and the lamp. */
export class Habitat {
  readonly group = new THREE.Group();
  readonly clock = { value: 0 };
  private readonly fog: THREE.MeshBasicMaterial;
  private readonly lamp: THREE.MeshBasicMaterial;
  /** The lamp bar, which hides itself from a camera that looks down past it. */
  private readonly bar = new THREE.Group();
  private readonly wall: THREE.Mesh;

  constructor(
    readonly terrain: Terrain,
    detail: Detail,
  ) {
    const { cfg } = terrain;
    const { width: w, depth: d, height: h } = cfg;
    // As much ground cover on every square centimetre as on the standard floor, up to a limit for the graphics card.
    const spread = (n: number) => Math.round(n * Math.min(4, (w * d) / 1040));
    const [mossCount, grassCount, litterCount, pebbleCount, twigCount] = [
      detail.moss,
      detail.grass,
      70,
      260,
      26,
    ].map(spread);
    const rng = new Rng(cfg.seed ^ 0x9a7d);
    const damp = noiseField(64, 5, 3, cfg.seed & 0xffff);
    const wet = (x: number, z: number) =>
      damp[(Math.floor(((z + d / 2) / d) * 63.9) & 63) * 64 + (Math.floor(((x + w / 2) / w) * 63.9) & 63)];
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const ground = (x: number, z: number) => terrain.sample(terrain.base, x, z);
    const put = (
      mesh: THREE.InstancedMesh,
      i: number,
      x: number,
      y: number,
      z: number,
      ry: number,
      sx: number,
      sy = sx,
      sz = sx,
      rx = 0,
      rz = 0,
    ) =>
      mesh.setMatrixAt(
        i,
        m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s.set(sx, sy, sz)),
      );
    const scatter = (
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      count: number,
      cast = false,
    ) => {
      const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, count));
      mesh.receiveShadow = true;
      mesh.castShadow = cast && detail.shadows;
      this.group.add(mesh);
      return mesh;
    };
    const { platform } = terrain;
    const free = (x: number, z: number, r: number) =>
      !cfg.platform || Math.max(Math.abs(x - platform.x), Math.abs(z - platform.z)) > PLATFORM.half + r;

    // Ground
    const g = new THREE.PlaneGeometry(w, d, terrain.nx - 1, terrain.nz - 1).rotateX(-Math.PI / 2);
    const p = g.getAttribute('position');
    const colour = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)];
      p.setY(i, terrain.base[i]);
      const m = THREE.MathUtils.smoothstep(wet(x, z), 0.48, 0.66);
      c.setRGB(0.3, 0.2, 0.13).lerp(new THREE.Color(0.17, 0.22, 0.09), m * 0.85);
      c.multiplyScalar(0.8 + 0.4 * wet(z * 0.9, x * 0.6));
      c.toArray(colour, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    g.computeVertexNormals();
    const earth = soil();
    [earth.map, earth.normalMap].forEach((t) => t.repeat.set(w / 7, d / 7));
    const groundMaterial = new THREE.MeshStandardMaterial({
      ...earth,
      vertexColors: true,
      roughness: 0.96,
      normalScale: new THREE.Vector2(1.1, 1.1),
    });
    const floor = new THREE.Mesh(g, groundMaterial);
    floor.receiveShadow = true;
    this.group.add(floor);
    this.strata(terrain, groundMaterial);

    // Stones, stumps and mushrooms stand exactly where the simulation has them.
    const rock = new THREE.MeshStandardMaterial({ ...stone(), color: 0x8d877c, roughness: 0.88 });
    const wood = new THREE.MeshStandardMaterial({ ...bark(), color: 0x9a7a5c, roughness: 0.95 });
    const green = new THREE.MeshStandardMaterial({ color: 0x55702f, roughness: 1 });
    terrain.landmarks.forEach((o, k) => {
      const y = ground(o.x, o.z);
      if (o.kind === 'mushroom') {
        this.mushroom(o, y, detail.shadows);
        return;
      }
      const mesh = new THREE.Mesh(lump(k + cfg.seed * 31, 18, 0.16), o.kind === 'rock' ? rock : wood);
      mesh.position.set(o.x, y - 0.05, o.z);
      mesh.scale.set(o.r, o.h, o.r);
      mesh.rotation.y = o.turn;
      mesh.castShadow = detail.shadows;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      if (o.tint > 0.35) {
        const cap = new THREE.Mesh(lump(k + cfg.seed * 31, 14, 0.16), green);
        cap.position.set(o.x - o.r * 0.12, y + o.h * 0.06, o.z - o.r * 0.1);
        cap.scale.set(o.r * 0.82, o.h * 0.98, o.r * 0.82);
        cap.rotation.y = o.turn;
        cap.receiveShadow = true;
        this.group.add(cap);
      }
    });

    if (!cfg.landscape) {
      this.fog = new THREE.MeshBasicMaterial();
      this.lamp = new THREE.MeshBasicMaterial();
      this.wall = new THREE.Mesh();
      this.glass(w, d, h);
      return;
    }

    // Moss: a dense short pile on damp ground, and on the shoulders of stones.
    const pileMaterial = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 });
    sway(pileMaterial, this.clock, 0.02);
    const pile = scatter(
      new THREE.ConeGeometry(0.5, 1, 4, 1, true).translate(0, 0.5, 0),
      pileMaterial,
      mossCount,
    );
    for (let i = 0; i < mossCount; i++) {
      let x = 0;
      let z = 0;
      for (let t = 0; t < 12; t++) {
        x = rng.range(-w / 2 + 0.1, w / 2 - 0.1);
        z = rng.range(-d / 2 + 0.1, d / 2 - 0.1);
        if (wet(x, z) > 0.53 && free(x, z, 0.1)) break;
      }
      const r = rng.range(0.05, 0.13);
      put(
        pile,
        i,
        x,
        terrain.height(x, z) - 0.03,
        z,
        rng.next() * 6.28,
        r,
        rng.range(0.14, 0.36),
        r,
        rng.sym() * 0.3,
        rng.sym() * 0.3,
      );
      tint(pile, i, rng.range(0.2, 0.28), rng.range(0.34, 0.52), rng.range(0.13, 0.28));
    }

    // Grass, thickest toward the back and sides so the middle stays open.
    const grassMaterial = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 });
    sway(grassMaterial, this.clock, 0.05);
    const grass = scatter(blade(), grassMaterial, grassCount, true);
    for (let i = 0; i < grassCount; i++) {
      let x = 0;
      let z = 0;
      for (let t = 0; t < 20; t++) {
        x = rng.range(-w / 2 + 0.3, w / 2 - 0.3);
        z = rng.range(-d / 2 + 0.3, d / 2 - 0.3);
        const edge = Math.max(Math.abs(x) / (w / 2), -z / (d / 2), (z / (d / 2)) * 0.62);
        if (rng.next() < edge ** 5 + (wet(x, z) > 0.62 ? 0.14 : 0) && free(x, z, 0.4)) break;
      }
      const back = z < -d * 0.25 ? 1.5 : 1;
      const tall = rng.range(0.7, 2.6) * back;
      put(
        grass,
        i,
        x,
        ground(x, z) - 0.05,
        z,
        rng.next() * 6.28,
        rng.range(0.8, 1.5),
        tall,
        tall * rng.range(0.4, 1.1),
      );
      tint(grass, i, rng.range(0.19, 0.29), rng.range(0.3, 0.52), rng.range(0.16, 0.34));
    }

    // Ferns and broad leaves along the back and corners.
    const fernMaterial = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 });
    sway(fernMaterial, this.clock, 0.05);
    const fern = scatter(frond(), fernMaterial, detail.ferns * 7, true);
    for (let i = 0; i < detail.ferns; i++) {
      const wallSide = rng.next();
      const x =
        wallSide < 0.6
          ? rng.range(-w / 2 + 1.5, w / 2 - 1.5)
          : (rng.next() < 0.5 ? -1 : 1) * (w / 2 - rng.range(1.2, 3.2));
      const z = wallSide < 0.6 ? -d / 2 + rng.range(1, 3.6) : rng.range(-d / 2 + 1, d / 2 - 4);
      const size = rng.range(2.6, 5.6) * (z < -d * 0.2 ? 1.15 : 0.8);
      const hue = rng.range(0.24, 0.31);
      for (let k = 0; k < 7; k++) {
        put(
          fern,
          i * 7 + k,
          x,
          ground(x, z) - 0.05,
          z,
          (k / 7) * 6.28 + rng.sym() * 0.4,
          size * rng.range(0.75, 1.1),
          size * rng.range(0.8, 1.35),
          size,
        );
        tint(fern, i * 7 + k, hue, rng.range(0.34, 0.5), rng.range(0.16, 0.28));
      }
    }
    const leafMaterial = new THREE.MeshStandardMaterial({
      map: leafShape('live'),
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.42,
    });
    sway(leafMaterial, this.clock, 0.03);
    const broad = scatter(broadLeaf(), leafMaterial, detail.leaves, true);
    for (let i = 0; i < detail.leaves; i++) {
      const cluster = Math.floor(i / 6);
      const cr = new Rng(cluster * 77 + cfg.seed);
      const side = cr.next();
      const x =
        (side < 0.55 ? cr.range(-w / 2 + 2, w / 2 - 2) : (cr.next() < 0.5 ? -1 : 1) * (w / 2 - 1.6)) +
        rng.sym() * 0.4;
      const z =
        (side < 0.55 ? -d / 2 + cr.range(1.2, 2.6) : cr.range(-d / 2 + 2, d / 2 - 6)) + rng.sym() * 0.4;
      const size = cr.range(3.4, 6.6) * rng.range(0.7, 1.1);
      put(
        broad,
        i,
        x,
        ground(x, z) - 0.1,
        z,
        (i % 6) * 1.05 + rng.sym() * 0.3,
        size,
        size,
        size,
        rng.range(-0.1, 0.35),
      );
      tint(broad, i, rng.range(0.22, 0.33), rng.range(0.15, 0.4), rng.range(0.45, 0.85));
    }

    // Litter, pebbles and twigs.
    const litterMaterial = new THREE.MeshStandardMaterial({
      map: leafShape('litter'),
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.85,
    });
    const litter = scatter(broadLeaf().rotateX(1.25), litterMaterial, litterCount, true);
    for (let i = 0; i < litterCount; i++) {
      const x = rng.range(-w / 2 + 1, w / 2 - 1);
      const z = rng.range(-d / 2 + 1, d / 2 - 1);
      const size = free(x, z, 1.6) ? rng.range(0.9, 2.4) : 0;
      put(
        litter,
        i,
        x,
        terrain.height(x, z) + 0.06,
        z,
        rng.next() * 6.28,
        size,
        size,
        size,
        rng.sym() * 0.12,
        rng.sym() * 0.25,
      );
      tint(litter, i, rng.range(0.05, 0.12), rng.range(0.2, 0.5), rng.range(0.4, 0.8));
    }
    const pebbles = scatter(lump(5, 7, 0.18), rock, pebbleCount, true);
    for (let i = 0; i < pebbleCount; i++) {
      const x = rng.range(-w / 2 + 0.4, w / 2 - 0.4);
      const z = rng.range(-d / 2 + 0.4, d / 2 - 0.4);
      const r = free(x, z, 0.4) ? 0.07 + 0.32 * rng.next() ** 3 : 0;
      put(pebbles, i, x, ground(x, z), z, rng.next() * 6.28, r, r * 0.7, r * rng.range(0.7, 1.1));
      tint(pebbles, i, rng.range(0.06, 0.12), rng.range(0.04, 0.2), rng.range(0.5, 1));
    }
    const twigs = scatter(
      new THREE.CylinderGeometry(0.05, 0.08, 1, 6).rotateZ(Math.PI / 2),
      wood,
      twigCount,
      true,
    );
    for (let i = 0; i < twigCount; i++) {
      const x = rng.range(-w / 2 + 3, w / 2 - 3);
      const z = rng.range(-d / 2 + 2, d / 2 - 2);
      const n = free(x, z, 2.5) ? rng.range(1.5, 4.5) : 0;
      put(
        twigs,
        i,
        x,
        terrain.height(x, z) + 0.07,
        z,
        rng.next() * 6.28,
        n,
        rng.range(0.7, 1.4),
        1,
        0,
        rng.sym() * 0.1,
      );
    }

    const { fog, lamp, wall } = this.glass(w, d, h);
    this.fog = fog;
    this.lamp = lamp;
    this.wall = wall;
  }

  private mushroom(o: Terrain['landmarks'][number], y: number, cast: boolean): void {
    const profile = (n: number, f: (t: number) => [number, number]) =>
      Array.from({ length: n + 1 }, (_, i) => new THREE.Vector2(...f(i / n)));
    const top = y + o.h * 1.07;
    const rim = y + o.h * 0.72;
    const hue = 0.045 + o.tint * 0.05;
    const cap = new THREE.Mesh(
      new THREE.LatheGeometry(
        profile(16, (t) => [
          o.r * Math.sin((t * Math.PI) / 2),
          rim + (top - rim) * Math.cos((t * Math.PI) / 2),
        ]),
        32,
      ),
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color().setHSL(hue, 0.55, 0.42),
        roughness: 0.42,
        clearcoat: 0.5,
        clearcoatRoughness: 0.35,
        side: THREE.DoubleSide,
      }),
    );
    const gills = new THREE.Mesh(
      new THREE.LatheGeometry(
        profile(8, (t) => [o.r * (0.98 - 0.8 * t), rim + 0.02 + o.h * 0.13 * Math.sin(t * 2)]),
        64,
      ),
      new THREE.MeshStandardMaterial({ color: 0xd8c4a0, roughness: 0.9, side: THREE.DoubleSide }),
    );
    const n = gills.geometry.getAttribute('position');
    for (let i = 0; i < n.count; i++) if (Math.floor(i / 9) % 2) n.setY(i, n.getY(i) + o.h * 0.045);
    gills.geometry.computeVertexNormals();
    const stem = new THREE.Mesh(
      new THREE.LatheGeometry(
        profile(10, (t) => [
          o.r * (0.24 + 0.1 * (1 - t) ** 3 + 0.03 * Math.sin(t * 9)),
          y - 0.2 + (rim - y + 0.35) * t,
        ]),
        20,
      ),
      new THREE.MeshStandardMaterial({ color: 0xe6dac2, roughness: 0.8 }),
    );
    const all = new THREE.Group();
    [cap, gills, stem].forEach((m) => {
      m.castShadow = cast;
      m.receiveShadow = true;
      all.add(m);
    });
    all.position.set(o.x, 0, o.z);
    this.group.add(all);
  }

  /** Soil seen through the glass, in layers, down to the drainage gravel. */
  private strata(t: Terrain, material: THREE.Material): void {
    const { width: w, depth: d } = t.cfg;
    const bottom = -3.2;
    const rows = 10;
    const side = (n: number, at: (i: number) => [number, number, number]) => {
      const pos: number[] = [];
      const col: number[] = [];
      const uv: number[] = [];
      const index: number[] = [];
      const layer = [
        [0.19, 0.12, 0.07],
        [0.15, 0.095, 0.06],
        [0.24, 0.16, 0.1],
        [0.12, 0.08, 0.055],
        [0.3, 0.27, 0.23],
      ];
      for (let i = 0; i < n; i++) {
        const [x, y, z] = at(i);
        for (let j = 0; j <= rows; j++) {
          const v = j / rows;
          pos.push(x, y + (bottom - y) * v, z);
          const c = layer[Math.max(0, Math.min(4, Math.floor(v * 4.6 + 0.35 * Math.sin(i * 0.12) + 0.2)))];
          const shade = 0.75 + 0.35 * Math.sin(i * 3.7 + j * 9.1) ** 2;
          col.push(c[0] * shade, c[1] * shade, c[2] * shade);
          uv.push((i * CELL) / w, (v * 3) / d);
          if (i && j) {
            const a = i * (rows + 1) + j;
            index.push(a, a - 1, a - rows - 2, a, a - rows - 2, a - rows - 1);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      g.computeVertexNormals();
      this.group.add(new THREE.Mesh(g, two));
    };
    const two = material.clone();
    two.side = THREE.DoubleSide;
    const y = (i: number, j: number) => t.base[j * t.nx + i];
    side(t.nx, (i) => [i * CELL - w / 2, y(i, t.nz - 1), d / 2]);
    side(t.nx, (i) => [i * CELL - w / 2, y(i, 0), -d / 2]);
    side(t.nz, (j) => [-w / 2, y(0, j), j * CELL - d / 2]);
    side(t.nz, (j) => [w / 2, y(t.nx - 1, j), j * CELL - d / 2]);
  }

  private glass(w: number, d: number, h: number) {
    const y0 = -3.4;
    const tall = h - y0;
    const pane = new THREE.MeshPhysicalMaterial({
      color: 0xcfe2df,
      transparent: true,
      opacity: 0.045,
      roughness: 0.03,
      metalness: 0,
      specularIntensity: 1,
      envMapIntensity: 1.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fog = new THREE.MeshBasicMaterial({
      map: condensation(),
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const add = (width: number, x: number, z: number, ry: number, misty: boolean) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(width, tall), pane);
      m.position.set(x, y0 + tall / 2, z);
      m.rotation.y = ry;
      m.renderOrder = 8;
      this.group.add(m);
      if (!misty) return;
      const f = new THREE.Mesh(new THREE.PlaneGeometry(width, tall * 0.62), fog);
      const uv = f.geometry.getAttribute('uv');
      for (let i = 0; i < 4; i++) uv.setX(i, (uv.getX(i) * width) / 13);
      f.position.set(x, y0 + tall * 0.31 + 2.6, z);
      f.rotation.y = ry;
      f.renderOrder = 7;
      this.group.add(f);
    };
    add(w, 0, d / 2, 0, false);
    add(w, 0, -d / 2, 0, true);
    add(d, -w / 2, 0, Math.PI / 2, true);
    add(d, w / 2, 0, Math.PI / 2, true);

    const edge = new THREE.MeshPhysicalMaterial({
      color: 0x9fd0c4,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
      envMapIntensity: 2.2,
    });
    const metal = new THREE.MeshStandardMaterial({ color: 0x2b2722, roughness: 0.36, metalness: 0.85 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xa27a42, roughness: 0.32, metalness: 0.95 });
    const box = (
      sx: number,
      sy: number,
      sz: number,
      x: number,
      y: number,
      z: number,
      m: THREE.Material,
      to = this.group,
    ) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
      b.position.set(x, y, z);
      to.add(b);
    };
    [-1, 1].forEach((a) => {
      [-1, 1].forEach((b) => box(0.16, tall, 0.16, (a * w) / 2, y0 + tall / 2, (b * d) / 2, edge));
      box(w + 0.5, 0.34, 0.34, 0, h, (a * d) / 2, metal);
      box(0.34, 0.34, d + 0.5, (a * w) / 2, h, 0, metal);
    });
    box(w + 1.6, 1.5, d + 1.6, 0, y0 - 0.72, 0, metal);
    box(w + 1.7, 0.12, d + 1.7, 0, y0 + 0.08, 0, brass);
    // Lamp bar over the middle, the visible source of the warm light.
    box(w * 0.62, 0.5, 1.5, 0, h + 1.7, -1, metal, this.bar);
    const lamp = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
    box(w * 0.58, 0.06, 1.1, 0, h + 1.42, -1, lamp, this.bar);
    [-1, 1].forEach((a) => box(0.14, 1.6, 0.14, a * w * 0.27, h + 0.9, -1, metal, this.bar));
    this.group.add(this.bar);

    const table = new THREE.Mesh(
      new THREE.CircleGeometry(170 * Math.max(1, w / 40), 64).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x0d0c0b, roughness: 0.42, metalness: 0.25 }),
    );
    table.position.y = y0 - 1.47;
    this.group.add(table);

    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(d, h * 0.9 + 3),
      new THREE.MeshPhysicalMaterial({
        color: 0x3a3630,
        transparent: true,
        opacity: 0.9,
        roughness: 0.12,
        side: THREE.DoubleSide,
        envMapIntensity: 1.4,
      }),
    );
    wall.rotation.y = Math.PI / 2;
    wall.position.y = h * 0.45 - 1.5;
    wall.visible = false;
    wall.renderOrder = 7;
    // A frame, or clear glass could not be seen at all.
    const [wide, high] = [d, h * 0.9 + 3];
    [
      [wide, 0.12, 0, high / 2],
      [0.12, high, -wide / 2, 0],
      [0.12, high, wide / 2, 0],
    ].forEach(([sx, sy, x, y]) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.12), brass);
      bar.position.set(x, y, 0);
      wall.add(bar);
    });
    this.group.add(wall);
    return { fog, lamp, wall };
  }

  update(
    time: number,
    light: number,
    humid: number,
    barrier: 'none' | 'opaque' | 'glass',
    eye: THREE.Vector3,
  ): void {
    this.bar.visible = eye.y < this.bar.children[0].position.y;
    this.clock.value = time;
    this.fog.opacity += (0.04 + 0.2 * humid - this.fog.opacity) * 0.02;
    // Droplets shine only as much as the light that falls on them.
    this.fog.color.setScalar(0.2 + 0.8 * light);
    this.lamp.color.setRGB(1, 0.82, 0.58).multiplyScalar(0.25 + 2.6 * light);
    this.wall.visible = barrier !== 'none';
    const wall = this.wall.material as THREE.MeshPhysicalMaterial;
    wall.opacity = barrier === 'glass' ? 0.12 : 0.94;
    // Glass that filled the depth buffer would hide whatever is drawn after it.
    wall.depthWrite = barrier === 'opaque';
  }
}
