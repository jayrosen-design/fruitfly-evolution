import * as THREE from 'three';

export type CameraMode = 'terrarium' | 'macro' | 'fly' | 'neural' | 'civilization' | 'cinematic';

export interface Inset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Pose {
  target: THREE.Vector3;
  yaw: number;
  pitch: number;
  distance: number;
  fov: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Orbit camera with a goal and a smoothed present, so every change of mode is a move and never a cut. */
export class Rig {
  readonly camera = new THREE.PerspectiveCamera(35, 1, 0.1, 420);
  readonly goal: Pose = { target: new THREE.Vector3(0, 3, 0), yaw: 0.32, pitch: 0.34, distance: 60, fov: 32 };
  private readonly now: Pose = {
    target: new THREE.Vector3(0, 4, 0),
    yaw: 0.75,
    pitch: 0.5,
    distance: 92,
    fov: 32,
  };
  mode: CameraMode = 'terrarium';
  reduced = false;
  /** Set by first-person view: position and direction of the fly's head. */
  private readonly eye = { on: 0, at: new THREE.Vector3(), yaw: 0, pitch: 0 };
  private touched = false;
  private readonly look = new THREE.Vector3();
  private readonly q1 = new THREE.Quaternion();

  /** Size of the floor against the standard one, which the distances below are made for. */
  readonly size: number;

  constructor(private readonly bounds: { width: number; depth: number; height: number }) {
    this.size = Math.max(1, bounds.width / 40);
    this.camera.far *= this.size;
  }

  get aspect(): number {
    return this.camera.aspect;
  }

  /** Share of the width and height that no panel covers. */
  private readonly open = { w: 1, h: 1 };

  /** Fit the view to the canvas, centred on the part of it that `inset` leaves uncovered. All in CSS pixels. */
  resize(width: number, height: number, inset: Inset): void {
    this.camera.aspect = width / height;
    this.open.w = Math.max(0.3, (width - inset.left - inset.right) / width);
    this.open.h = Math.max(0.3, (height - inset.top - inset.bottom) / height);
    this.camera.setViewOffset(
      width,
      height,
      (inset.right - inset.left) / 2,
      (inset.bottom - inset.top) / 2,
      width,
      height,
    );
    if (!this.touched) this.setMode(this.mode);
  }

  /** Distance at which a box of the given width and height fits the open part of the view. */
  private fit(wide: number, tall: number, fov: number): number {
    const t = Math.tan((fov * Math.PI) / 360) * 2;
    return Math.max(wide / (t * this.camera.aspect * this.open.w), tall / (t * this.open.h));
  }

  setMode(mode: CameraMode): void {
    const { goal, bounds } = this;
    this.mode = mode;
    this.touched = false;
    const portrait = (this.camera.aspect * this.open.w) / this.open.h < 0.95;
    if (mode === 'terrarium') {
      goal.fov = portrait ? 46 : 32;
      goal.yaw = portrait ? 1.28 : 0.3;
      goal.pitch = portrait ? 0.46 : 0.33;
      goal.target.set(0, portrait ? 2.5 : 3.6, 0);
      goal.distance = portrait
        ? this.fit(bounds.depth * 0.98, 22, 46) + 4
        : this.fit(bounds.width * 1.02, 24, 32) + 5;
    } else if (mode === 'civilization') {
      goal.fov = 28;
      goal.yaw = portrait ? Math.PI / 2 : 0;
      goal.pitch = 1.42;
      goal.target.set(0, 0, 0);
      goal.distance = portrait
        ? this.fit(bounds.depth * 1.08, bounds.width * 1.1, 28)
        : this.fit(bounds.width * 1.08, bounds.depth * 1.1, 28);
    } else if (mode === 'macro' || mode === 'neural') {
      goal.fov = 26;
      goal.pitch = 0.36;
      goal.distance = mode === 'neural' ? 2.7 : 3.6;
    } else if (mode === 'cinematic') goal.fov = 30;
  }

  orbit(dx: number, dy: number): void {
    this.touched = true;
    this.goal.yaw -= dx * 0.0052;
    this.goal.pitch = THREE.MathUtils.clamp(this.goal.pitch + dy * 0.0045, 0.03, 1.5);
  }

  zoom(factor: number): void {
    this.touched = true;
    this.goal.distance = THREE.MathUtils.clamp(this.goal.distance * factor, 1.2, 150 * this.size);
  }

  pan(dx: number, dy: number): void {
    if (this.mode === 'macro' || this.mode === 'neural') return;
    this.touched = true;
    const { goal, bounds } = this;
    const k = goal.distance * 0.0011;
    const c = Math.cos(goal.yaw);
    const s = Math.sin(goal.yaw);
    goal.target.x = THREE.MathUtils.clamp(
      goal.target.x - (dx * c + dy * s * 1.2) * k,
      -bounds.width / 2,
      bounds.width / 2,
    );
    goal.target.z = THREE.MathUtils.clamp(
      goal.target.z - (-dx * s + dy * c * 1.2) * k,
      -bounds.depth / 2,
      bounds.depth / 2,
    );
  }

  follow(x: number, y: number, z: number): void {
    this.goal.target.set(x, y, z);
  }

  /** Move toward the goal. Close subjects are followed tightly so that they stay in frame. */
  update(dt: number, head: { x: number; y: number; z: number; heading: number; pitch: number } | null): void {
    const { now, goal, camera, eye } = this;
    const rate = (v: number) => (this.reduced ? 1 : 1 - Math.exp(-dt * v));
    const k = rate(this.mode === 'cinematic' ? 1.1 : 3.2);
    const close = goal.distance < 9 && now.distance < 14;
    now.target.lerp(goal.target, close ? rate(9) : k);
    now.yaw += wrap(goal.yaw - now.yaw) * rate(this.touched ? 14 : 2.4);
    now.pitch += (goal.pitch - now.pitch) * rate(this.touched ? 14 : 2.6);
    now.distance *= (goal.distance / now.distance) ** (this.touched ? rate(12) : k);
    now.fov += (goal.fov - now.fov) * k;
    const c = Math.cos(now.pitch);
    camera.position.set(
      now.target.x + Math.sin(now.yaw) * c * now.distance,
      now.target.y + Math.sin(now.pitch) * now.distance,
      now.target.z + Math.cos(now.yaw) * c * now.distance,
    );
    camera.lookAt(now.target);

    eye.on += ((head && this.mode === 'fly' ? 1 : 0) - eye.on) * rate(3.4);
    if (head) {
      eye.at.set(head.x, head.y, head.z);
      eye.yaw += wrap(head.heading - eye.yaw) * rate(9);
      eye.pitch += (head.pitch - eye.pitch) * rate(6);
    }
    if (eye.on > 0.002) {
      const e = eye.on > 0.985 ? 1 : eye.on;
      this.q1.copy(camera.quaternion);
      camera.position.lerp(eye.at, e);
      this.look.set(Math.cos(eye.yaw), Math.sin(eye.pitch) - 0.12, Math.sin(eye.yaw)).add(camera.position);
      camera.lookAt(this.look);
      camera.quaternion.slerpQuaternions(this.q1, camera.quaternion.clone(), e);
      camera.fov = now.fov + (100 - now.fov) * e;
    } else camera.fov = now.fov;
    camera.near = eye.on > 0.5 ? 0.03 : Math.max(0.05, now.distance * 0.02);
    camera.updateProjectionMatrix();
  }

  /** True once the view is mostly inside the fly's head. */
  get inside(): boolean {
    return this.eye.on > 0.9;
  }

  get distance(): number {
    return this.now.distance;
  }
}
