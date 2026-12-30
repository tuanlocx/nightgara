import type { BuildStats } from '../types/bike';
import { HP_CONSTANT } from './physics';

export interface DynoPoint {
  rpm: number;
  hp: number;
  torque: number;
}

export interface DynoPeaks {
  maxHp: number;
  hpRpm: number;
  maxTorque: number;
  torqueRpm: number;
}

export interface DynoRunSample {
  /** seconds from start of the pull */
  t: number;
  rpm: number;
  gearIndex: number;
  speedKmh: number;
  hp: number;
  torque: number;
}

export function dynoPointAt(stats: BuildStats, rpm: number): DynoPoint {
  const torque = stats.torqueAt(rpm);
  return {
    rpm,
    hp: (torque * rpm) / HP_CONSTANT,
    torque,
  };
}

/** Sample HP/Torque curve from idle to redline. */
export function sampleDynoCurve(stats: BuildStats, samples = 72): DynoPoint[] {
  const points: DynoPoint[] = [];
  const from = stats.idleRpm;
  const to = stats.redlineRpm;
  for (let i = 0; i <= samples; i += 1) {
    const rpm = from + ((to - from) * i) / samples;
    points.push(dynoPointAt(stats, rpm));
  }
  return points;
}

export function findDynoPeaks(stats: BuildStats): DynoPeaks {
  let maxHp = 0;
  let hpRpm = stats.hpPeakRpm;
  let maxTorque = 0;
  let torqueRpm = stats.torquePeakRpm;
  for (let rpm = stats.idleRpm; rpm <= stats.redlineRpm; rpm += 25) {
    const p = dynoPointAt(stats, rpm);
    if (p.hp > maxHp) {
      maxHp = p.hp;
      hpRpm = rpm;
    }
    if (p.torque > maxTorque) {
      maxTorque = p.torque;
      torqueRpm = rpm;
    }
  }
  return { maxHp, hpRpm, maxTorque, torqueRpm };
}

/**
 * Simulate an inertia dyno pull: accelerate through all gears at wide-open
 * throttle, shifting near redline, and record rpm for audio + chart cursor.
 */
export function simulateDynoPull(stats: BuildStats): DynoRunSample[] {
  const samples: DynoRunSample[] = [];
  const circumference = 2 * Math.PI * stats.wheelRadiusM;
  let speed = Math.max(1.2, (stats.idleRpm / 60 / (stats.gearRatios[0] * stats.finalDrive)) * circumference);
  let gear = 0;
  let t = 0;
  const dt = 1 / 60;
  const effectiveMass = stats.weightKg * 0.72; // dyno roller inertia equivalent
  let shiftHold = 0;
  let guard = 0;

  while (gear < stats.gearCount && guard < 60 * 30) {
    guard += 1;
    const ratio = stats.gearRatios[gear] * stats.finalDrive;
    const rpm = (speed / circumference) * 60 * ratio;
    const torque = stats.torqueAt(Math.min(rpm, stats.redlineRpm));
    const hp = (torque * Math.min(rpm, stats.redlineRpm)) / HP_CONSTANT;

    samples.push({
      t,
      rpm,
      gearIndex: gear,
      speedKmh: speed * 3.6,
      hp,
      torque,
    });

    if (shiftHold > 0) {
      shiftHold -= dt;
      t += dt;
      continue;
    }

    if (rpm >= stats.redlineRpm * 0.975) {
      if (gear >= stats.gearCount - 1) break;
      gear += 1;
      shiftHold = 0.12;
      t += dt;
      continue;
    }

    const accel = (torque * ratio * stats.driveEfficiency) / (stats.wheelRadiusM * effectiveMass);
    speed += accel * dt;
    t += dt;
  }
  return samples;
}

/** Downsample to keep only samples at fixed ~20ms resolution while keeping shift jumps. */
export function downsampleDynoRun(samples: DynoRunSample[], stepSeconds = 0.02): DynoRunSample[] {
  if (samples.length === 0) return [];
  const result: DynoRunSample[] = [samples[0]];
  let lastT = samples[0].t;
  for (let i = 1; i < samples.length; i += 1) {
    const sample = samples[i];
    const prev = samples[i - 1];
    if (sample.t - lastT >= stepSeconds || sample.gearIndex !== prev.gearIndex) {
      result.push(sample);
      lastT = sample.t;
    }
  }
  const last = samples[samples.length - 1];
  if (result[result.length - 1] !== last) result.push(last);
  return result;
}

export function evaluatePowerAtSpeed(
  stats: BuildStats,
  speedMs: number,
  gearIndex: number,
): { rpm: number; hp: number; torque: number } {
  const circumference = 2 * Math.PI * stats.wheelRadiusM;
  const ratio = stats.gearRatios[Math.max(0, Math.min(stats.gearCount - 1, gearIndex))] * stats.finalDrive;
  const rpm = Math.max(stats.idleRpm, (speedMs / circumference) * 60 * ratio);
  const p = dynoPointAt(stats, Math.min(rpm, stats.redlineRpm));
  return { rpm: p.rpm, hp: p.hp, torque: p.torque };
}
