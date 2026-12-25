import { EMISSIONS } from '../simulation/evolution/genome';
import type { Settings } from '../store/app';
import type { Stage } from '../rendering/stage';
import { FRAME, STRIDE, type Detail } from '../workers/protocol';
import type { Universe } from '../workers/universe';

const VOICES = 7;
/** Below this distance in centimetres a source is at full volume. */
const NEAR = 7;

interface Voice {
  hum: OscillatorNode;
  gain: GainNode;
  pan: StereoPannerNode;
}

const loudness = (d: number) => Math.min(1, (NEAR / Math.max(NEAR, d)) ** 1.7);

/**
 * Every sound follows something that is happening. Wings are the nearest agents in flight, taps are pulses as they are
 * made, and the neural voice plays the memory cells that are active in the selected agent.
 */
export class Sound {
  private readonly ctx = new AudioContext();
  private readonly master = this.ctx.createGain();
  private readonly buses: Record<'wings' | 'habitat' | 'signals' | 'neural', GainNode>;
  private readonly voices: Voice[];
  private readonly rain: GainNode;
  private heard = 0;
  private cells = '';
  private handle = 0;

  constructor(
    private readonly read: () => {
      universe?: Universe;
      stage: Stage | null;
      raining: boolean;
      detail?: Detail;
      settings: Settings;
      running: boolean;
    },
  ) {
    const { ctx } = this;
    const limiter = ctx.createDynamicsCompressor();
    this.master.gain.value = 0;
    this.master.connect(limiter).connect(ctx.destination);
    const bus = () => {
      const g = ctx.createGain();
      g.connect(this.master);
      return g;
    };
    this.buses = { wings: bus(), habitat: bus(), signals: bus(), neural: bus() };

    this.voices = Array.from({ length: VOICES }, (_, i) => {
      const hum = ctx.createOscillator();
      const soft = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const pan = ctx.createStereoPanner();
      hum.type = 'sawtooth';
      // A fruit fly beats its wings about 200 times a second.
      hum.frequency.value = 196 + i * 5.3;
      soft.type = 'lowpass';
      soft.frequency.value = 720;
      gain.gain.value = 0;
      hum.connect(soft).connect(gain).connect(pan).connect(this.buses.wings);
      hum.start();
      return { hum, gain, pan };
    });

    const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const hiss = (type: BiquadFilterType, frequency: number, level: number) => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = frequency;
      const g = ctx.createGain();
      g.gain.value = level;
      src.connect(f).connect(g).connect(this.buses.habitat);
      src.start();
      return g;
    };
    hiss('lowpass', 170, 0.16);
    this.rain = hiss('highpass', 2400, 0);
    this.handle = window.setInterval(() => this.update(), 60);
  }

  /** Browsers allow sound only after a tap or key press. */
  resume(): void {
    void this.ctx.resume();
  }

  private blip(
    bus: GainNode,
    frequency: number,
    at: number,
    length: number,
    level: number,
    pan: number,
    type: OscillatorType = 'sine',
  ): void {
    const { ctx } = this;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const p = ctx.createStereoPanner();
    o.type = type;
    o.frequency.value = frequency;
    p.pan.value = pan;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(p).connect(bus);
    o.start(at);
    o.stop(at + length + 0.02);
  }

  private update(): void {
    const { universe: u, stage, raining, detail, settings, running } = this.read();
    const now = this.ctx.currentTime;
    const glide = (p: AudioParam, v: number, time = 0.08) => p.setTargetAtTime(v, now, time);
    const { volumes } = settings;
    glide(this.master.gain, settings.muted || document.hidden ? 0 : volumes.master);
    (Object.keys(this.buses) as (keyof Sound['buses'])[]).forEach((k) =>
      glide(this.buses[k].gain, volumes[k]),
    );
    glide(this.rain.gain, raining ? 0.13 : 0, 0.6);
    if (settings.muted || !u?.current || !stage) return;
    const ear = stage.ear();
    const place = (x: number, y: number, z: number): [number, number] => {
      const [dx, dy, dz] = [x - ear.x, y - ear.y, z - ear.z];
      const far = Math.hypot(dx, dy, dz);
      return [far, Math.max(-1, Math.min(1, ((dx * ear.rx + dz * ear.rz) / Math.max(1, far)) * 1.4))];
    };

    const near: [number, number, number][] = [];
    const a = u.current.agents;
    if (running) {
      for (let o = 0; o < a.length; o += STRIDE) {
        if (!a[o] || a[o + FRAME.mode] !== 1) continue;
        const [far, pan] = place(a[o + FRAME.x], a[o + FRAME.y], a[o + FRAME.z]);
        near.push([far, pan, a[o + FRAME.speed]]);
      }
    }
    near.sort((p, q) => p[0] - q[0]);
    this.voices.forEach((v, i) => {
      const s = near[i];
      glide(v.gain.gain, s ? 0.075 * loudness(s[0]) + 0.004 : 0, 0.12);
      if (!s) return;
      glide(v.pan.pan, s[1]);
      glide(v.hum.frequency, 192 + i * 5.3 + s[2] * 2.2);
    });

    const fresh = u.pulses.filter((p) => p.at > this.heard).slice(-6);
    this.heard = u.pulses.at(-1)?.at ?? this.heard;
    fresh.forEach((p) => {
      const [far, pan] = place(p.x, 0, p.z);
      const level = 0.05 + 0.4 * loudness(far);
      // Pulse signals tap once for each pulse. Chemical ones have no sound, so they get a faint tone of their own.
      if (p.signal >= 3)
        for (let k = 0; k <= p.signal - 3 && p.signal < EMISSIONS.length - 1; k++)
          this.blip(this.buses.signals, 118, now + k * 0.13, 0.12, level, pan, 'triangle');
      if (p.signal < 3) this.blip(this.buses.signals, [523, 622, 784][p.signal], now, 0.5, level * 0.22, pan);
      if (p.signal === EMISSIONS.length - 1) this.blip(this.buses.signals, 392, now, 0.7, level * 0.6, pan);
    });

    if (!detail?.alive || !running) return;
    const cells = [...detail.active].join();
    if (cells === this.cells) return;
    this.cells = cells;
    // A pentatonic scale, one note for each active memory cell, louder where the cell has learned something.
    const scale = [0, 2, 4, 7, 9];
    [...detail.active].slice(0, 5).forEach((c, k) => {
      const w = Math.abs(detail.short[c] + detail.long[c]);
      this.blip(
        this.buses.neural,
        220 * 2 ** ((scale[c % 5] + 12 * (c % 3)) / 12),
        now + k * 0.03,
        0.28,
        0.03 + 0.14 * Math.min(1, w),
        0,
      );
    });
  }

  close(): void {
    clearInterval(this.handle);
    void this.ctx.close();
  }
}
