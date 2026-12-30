import type { ExhaustStyle } from '../types/bike';
import { clamp, clamp01 } from '../utils/math';

interface EngineNodes {
  oscSaw: OscillatorNode;
  oscSub: OscillatorNode;
  oscHigh: OscillatorNode;
  oscMetal: OscillatorNode;
  sawGain: GainNode;
  subGain: GainNode;
  highGain: GainNode;
  metalGain: GainNode;
  filter: BiquadFilterNode;
  shaper: WaveShaperNode;
  engineGain: GainNode;
}

export interface EngineSoundParams {
  rpm: number;
  throttle: number;
  redline: number;
  gearLabel: string;
  exhaustStyle: ExhaustStyle;
  cylinders: number;
  active: boolean;
}

interface ExhaustTone {
  cutoff: number;
  resonance: number;
  saw: number;
  sub: number;
  high: number;
  metal: number;
  level: number;
  drive: number;
}

const EXHAUST_TONES: Record<ExhaustStyle, ExhaustTone> = {
  classic: { cutoff: 0.85, resonance: 0.7, saw: 0.5, sub: 0.55, high: 0.16, metal: 0.0, level: 0.9, drive: 1.4 },
  round: { cutoff: 1.08, resonance: 1.2, saw: 0.62, sub: 0.45, high: 0.25, metal: 0.04, level: 1.0, drive: 2.4 },
  trioval: { cutoff: 1.3, resonance: 1.8, saw: 0.7, sub: 0.38, high: 0.34, metal: 0.1, level: 1.08, drive: 3.4 },
  titanium: { cutoff: 1.55, resonance: 2.5, saw: 0.74, sub: 0.3, high: 0.42, metal: 0.22, level: 1.16, drive: 4.4 },
};

function makeDriveCurve(amount: number): Float32Array {
  const n = 256;
  const curve = new Float32Array(n);
  const k = amount * 8;
  for (let i = 0; i < n; i += 1) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

class EngineAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engine: EngineNodes | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private screechGain: GainNode | null = null;
  private screechBuffer: AudioBufferSourceNode | null = null;
  private volume = 0.7;
  private muted = false;
  private currentTone: ExhaustTone = EXHAUST_TONES.classic;

  get context(): AudioContext | null {
    return this.ctx;
  }

  /** Must be called from a user gesture at least once. */
  ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;
    const AudioCtor: typeof AudioContext | undefined =
      window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      const ctx = new AudioCtor();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      master.connect(ctx.destination);
      this.master = master;

      // 1 second of white noise reused by all noise-based effects
      const length = Math.floor(ctx.sampleRate * 1.5);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
      return ctx;
    } catch {
      this.ctx = null;
      this.master = null;
      return null;
    }
  }

  async unlock(): Promise<void> {
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Browser may reject background resume â€” next gesture will retry.
      }
    }
  }

  setVolume(value: number): void {
    this.volume = clamp01(value);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** Start the continuous engine synth voice. Safe to call repeatedly. */
  startEngine(exhaustStyle: ExhaustStyle): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    if (this.engine) return;

    const tone = EXHAUST_TONES[exhaustStyle] ?? EXHAUST_TONES.classic;
    this.currentTone = tone;

    const oscSaw = ctx.createOscillator();
    oscSaw.type = 'sawtooth';
    const oscSub = ctx.createOscillator();
    oscSub.type = 'square';
    const oscHigh = ctx.createOscillator();
    oscHigh.type = 'sawtooth';
    const oscMetal = ctx.createOscillator();
    oscMetal.type = 'triangle';

    const sawGain = ctx.createGain();
    const subGain = ctx.createGain();
    const highGain = ctx.createGain();
    const metalGain = ctx.createGain();
    sawGain.gain.value = tone.saw;
    subGain.gain.value = tone.sub;
    highGain.gain.value = tone.high;
    metalGain.gain.value = tone.metal;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    filter.Q.value = tone.resonance;

    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDriveCurve(tone.drive) as Float32Array<ArrayBuffer>;
    shaper.oversample = '2x';

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;

    oscSaw.connect(sawGain).connect(filter);
    oscSub.connect(subGain).connect(filter);
    oscHigh.connect(highGain).connect(filter);
    oscMetal.connect(metalGain).connect(filter);
    filter.connect(shaper).connect(engineGain).connect(this.master);

    const baseFreq = 60;
    oscSaw.frequency.value = baseFreq;
    oscSub.frequency.value = baseFreq * 0.5;
    oscHigh.frequency.value = baseFreq * 2.01;
    oscMetal.frequency.value = baseFreq * 3.02;
    oscSaw.start();
    oscSub.start();
    oscHigh.start();
    oscMetal.start();

    this.engine = {
      oscSaw,
      oscSub,
      oscHigh,
      oscMetal,
      sawGain,
      subGain,
      highGain,
      metalGain,
      filter,
      shaper,
      engineGain,
    };
  }

  updateEngine(params: EngineSoundParams): void {
    const ctx = this.ctx;
    const engine = this.engine;
    if (!ctx || !engine) return;
    const tone = EXHAUST_TONES[params.exhaustStyle] ?? EXHAUST_TONES.classic;
    if (tone !== this.currentTone) {
      this.currentTone = tone;
      engine.sawGain.gain.setTargetAtTime(tone.saw, ctx.currentTime, 0.08);
      engine.subGain.gain.setTargetAtTime(tone.sub, ctx.currentTime, 0.08);
      engine.highGain.gain.setTargetAtTime(tone.high, ctx.currentTime, 0.08);
      engine.metalGain.gain.setTargetAtTime(tone.metal, ctx.currentTime, 0.08);
      engine.filter.Q.setTargetAtTime(tone.resonance, ctx.currentTime, 0.08);
      engine.shaper.curve = makeDriveCurve(tone.drive) as Float32Array<ArrayBuffer>;
    }
    const rpmNorm = clamp01(params.rpm / Math.max(1, params.redline));
    // Authentic firing frequency ratio: single vs twin vs screaming inline-4
    const cylFactor = params.cylinders >= 4 ? 1.85 : params.cylinders >= 2 ? 1.12 : 1.18;
    const fundamental = Math.max(22, (params.rpm / 60) * cylFactor);
    const now = ctx.currentTime;
    const smooth = 0.018;
    engine.oscSaw.frequency.setTargetAtTime(fundamental, now, smooth);
    engine.oscSub.frequency.setTargetAtTime(fundamental * 0.5, now, smooth);
    engine.oscHigh.frequency.setTargetAtTime(fundamental * 2.005, now, smooth);
    engine.oscMetal.frequency.setTargetAtTime(fundamental * 3.01, now, smooth);

    const cutoff = 260 + params.rpm * 0.095 * tone.cutoff + params.throttle * 950 * tone.cutoff;
    engine.filter.frequency.setTargetAtTime(Math.min(6500, cutoff), now, 0.025);

    const throttle = clamp01(params.throttle);
    const load = params.active ? 1 : 0;
    const idlePurr = 0.22 + 0.78 * rpmNorm;
    const targetGain = load * tone.level * (0.028 + throttle * 0.075) * idlePurr;
    engine.engineGain.gain.setTargetAtTime(targetGain, now, 0.03);

    // Subtle roughness modulation from RPM â€” cheap vibrato on detune
    engine.oscSaw.detune.setTargetAtTime(Math.sin(now * 41) * 6 * rpmNorm, now, 0.02);
  }

  stopEngine(): void {
    const ctx = this.ctx;
    const engine = this.engine;
    if (!ctx || !engine) return;
    this.engine = null;
    const now = ctx.currentTime;
    try {
      engine.engineGain.gain.cancelScheduledValues(now);
      engine.engineGain.gain.setTargetAtTime(0, now, 0.03);
      const stopAt = now + 0.14;
      engine.oscSaw.stop(stopAt);
      engine.oscSub.stop(stopAt);
      engine.oscHigh.stop(stopAt);
      engine.oscMetal.stop(stopAt);
    } catch {
      // already stopped
    }
    this.setScreech(0);
  }

  private withNoise(build: (source: AudioBufferSourceNode, ctx: AudioContext, master: AudioNode, now: number) => void): void {
    const ctx = this.ensure();
    if (!ctx || !this.master || !this.noiseBuffer) return;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    build(source, ctx, this.master, ctx.currentTime);
  }

  /** Exhaust pop / backfire. kind 'blue' is used for NOS + perfect shift afterfire. */
  playBackfire(kind: 'orange' | 'blue' | 'crackle' = 'orange'): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const isBlue = kind === 'blue';
    const isCrackle = kind === 'crackle';
    const duration = isBlue ? 0.26 : isCrackle ? 0.09 : 0.2;
    this.withNoise((source, c, master, start) => {
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isBlue ? 1900 : isCrackle ? 1300 : 780, start);
      filter.frequency.exponentialRampToValueAtTime(isBlue ? 620 : 240, start + duration);
      filter.Q.value = isBlue ? 0.8 : 1.1;
      const gain = c.createGain();
      const peak = isBlue ? 0.4 : isCrackle ? 0.16 : 0.3;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      source.connect(filter).connect(gain).connect(master);
      try {
        source.start(start);
      } catch {
        // ignore
      }
    });
    // Low-frequency thump
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isBlue ? 120 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(isBlue ? 42 : 38, now + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(isBlue ? 0.22 : 0.16, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Mechanical shift "cáº¡ch" + optional perfect-shift pop. */
  playShift(perfect: boolean): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    this.withNoise((source, c, master, start) => {
      const filter = c.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = perfect ? 1800 : 1300;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.055);
      source.connect(filter).connect(gain).connect(master);
      try {
        source.start(start, Math.random() * 0.3, 0.07);
      } catch {
        // ignore
      }
    });
    const click = ctx.createOscillator();
    click.type = 'square';
    click.frequency.setValueAtTime(perfect ? 260 : 170, now);
    click.frequency.exponentialRampToValueAtTime(70, now + 0.045);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.09, now);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    click.connect(cg).connect(this.master);
    click.start(now);
    click.stop(now + 0.06);
    if (perfect) {
      this.playBackfire('blue');
    }
  }

  playBeep(frequency = 640, duration = 0.12, kind: 'count' | 'go' = 'count'): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = kind === 'go' ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(frequency, now);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = kind === 'go' ? 3200 : 1800;
    const g = ctx.createGain();
    const peak = kind === 'go' ? 0.2 : 0.12;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.01);
    g.gain.setValueAtTime(peak, now + duration * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(filter).connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playNitro(): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    this.withNoise((source, c, master, start) => {
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(3200, start);
      filter.frequency.exponentialRampToValueAtTime(700, start + 0.75);
      filter.Q.value = 0.7;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.26, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.8);
      source.connect(filter).connect(gain).connect(master);
      try {
        source.start(start, Math.random() * 0.3, 0.9);
      } catch {
        // ignore
      }
    });
    this.playBackfire('blue');
    void now;
  }

  playOverheat(): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i += 1) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(920 - i * 140, now + i * 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + i * 0.12);
      g.gain.exponentialRampToValueAtTime(0.1, now + i * 0.12 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.16);
      osc.connect(g).connect(this.master);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.18);
    }
  }

  playDnf(): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    this.withNoise((source, c, master, start) => {
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, start);
      filter.frequency.exponentialRampToValueAtTime(180, start + 0.8);
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.3, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);
      source.connect(filter).connect(gain).connect(master);
      try {
        source.start(start, Math.random() * 0.2, 0.9);
      } catch {
        // ignore
      }
    });
  }

  playScreech(duration = 0.3): void {
    this.setScreech(1);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => this.setScreech(0), duration * 1000);
    }
  }

  /** Continuous tire screech driven by wheelspin amount 0..1. */
  setScreech(level: number): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const amount = clamp(level, 0, 1);
    if (!this.screechGain) {
      if (amount <= 0) return;
      if (!this.noiseBuffer) return;
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1550;
      filter.Q.value = 5.5;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(this.master);
      source.start();
      this.screechBuffer = source;
      this.screechGain = gain;
    }
    this.screechGain.gain.setTargetAtTime(amount * 0.16, ctx.currentTime, 0.04);
  }

  dispose(): void {
    this.stopEngine();
    try {
      this.screechBuffer?.stop();
    } catch {
      // ignore
    }
    this.screechBuffer = null;
    this.screechGain = null;
    if (this.ctx) {
      void this.ctx.close();
    }
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
  }
}

let singleton: EngineAudio | null = null;

export function getAudioEngine(): EngineAudio {
  if (!singleton) singleton = new EngineAudio();
  return singleton;
}

export type { EngineAudio };
