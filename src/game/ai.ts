import type { AIProfile, RacePhase } from '../types/race';
import type { PhysicsInput, RacerRuntime } from './physics';
import { clamp, clamp01, lerp } from '../utils/math';

export interface AIContext {
  phase: RacePhase;
  dt: number;
  raceTimeMs: number;
  raceDistance: number;
  /** Countdown elapsed seconds (0..2.7). */
  countdownElapsed: number;
}

export interface AIController {
  profile: AIProfile;
  seed: number;
  liftTimer: number;
  shiftHold: number;
  nitroCooldown: number;
  lastBottles: number;
  heatLift: boolean;
  launchJitter: number;
  lastShiftGear: number;
}

export function createAIController(profile: AIProfile, seed = 7): AIController {
  return {
    profile,
    seed,
    liftTimer: 0,
    shiftHold: 0,
    nitroCooldown: 0,
    lastBottles: 0,
    heatLift: false,
    launchJitter: 0,
    lastShiftGear: -1,
  };
}

/** Deterministic pseudo-random helper in [-1, 1]. */
function noise01(seed: number, n: number): number {
  const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

/**
 * Decide throttle / shift / tuck / NOS for an AI racer.
 * Mirrors real controls so AI and player obey exactly the same physics.
 */
export function updateAIController(
  controller: AIController,
  state: RacerRuntime,
  ctx: AIContext,
): PhysicsInput {
  const profile = controller.profile;
  const b = state.build;
  const skill = clamp01(profile.skill);

  if (ctx.phase === 'countdown') {
    // Hold RPM inside the launch window. Lower-skilled riders hold it rougher.
    const targetFactor = clamp(profile.launchTargetFactor, 0.6, 0.95);
    const targetRpm = b.torquePeakRpm * targetFactor;
    const jitterBand = (1 - skill) * 260;
    const aim = clamp(targetRpm, b.launchMinRpm + 120, b.launchMaxRpm - 120) + controller.launchJitter - jitterBand * 0.3;
    const throttle = state.rpm < aim ? 1 : state.rpm > aim + 180 ? 0 : 0.35;
    controller.launchJitter = noise01(controller.seed + 3, Math.floor(ctx.countdownElapsed * 9)) * (1 - skill) * 90;
    return { throttle, shift: false, tuck: false, nitro: false };
  }

  controller.liftTimer = Math.max(0, controller.liftTimer - ctx.dt);
  controller.nitroCooldown = Math.max(0, controller.nitroCooldown - ctx.dt);

  // Detect a consumed nitro bottle to space out multi-bottle use.
  if (state.nitroBottlesLeft < controller.lastBottles) {
    controller.nitroCooldown = 1.35 + (1 - skill) * 0.9;
  }
  controller.lastBottles = state.nitroBottlesLeft;

  let throttle = 1;
  let tuck = false;
  let wantShift = false;
  let wantNitro = false;

  // Human-like reaction delay right after GO
  if (ctx.raceTimeMs < profile.reaction * 1000) {
    throttle = 0;
  }

  // Heat management: skilled riders lift before cooking the engine
  const heatLimit = 97 - skill * 7;
  if (state.heat > heatLimit) controller.heatLift = true;
  if (controller.heatLift && state.heat < heatLimit - 8) controller.heatLift = false;
  if (controller.heatLift && !state.finished) {
    throttle = Math.min(throttle, 0.28);
  }

  // Wheelie control: lift off if nose climbs above each rider's comfort zone
  if (state.wheelieAngle > profile.wheelieSafeAngle) {
    controller.liftTimer = Math.max(controller.liftTimer, 0.16);
  }
  if (state.wheelieAngle > 44) {
    controller.liftTimer = Math.max(controller.liftTimer, 0.22);
  }
  if (controller.liftTimer > 0) {
    throttle = Math.min(throttle, 0.05);
  }

  // ── Gear shifting ─────────────────────────────────────────────────────────
  if (
    state.gearIndex >= 0 &&
    state.gearIndex < b.gearCount - 1 &&
    !state.shifting &&
    state.gearIndex !== controller.lastShiftGear
  ) {
    // Compute the target shift RPM once per gear and cache it in shiftHold? Use seed.
    const jitter = noise01(controller.seed + state.gearIndex * 17, 5) * profile.shiftJitterRpm;
    const bias = clamp01(profile.shiftBias + noise01(controller.seed + state.gearIndex * 31, 9) * (1 - skill) * 0.16);
    const targetRpm = clamp(
      lerp(b.shiftMinRpm, b.shiftMaxRpm, bias) + jitter * (1.15 - skill * 0.45),
      b.shiftMinRpm * 0.8,
      b.shiftMaxRpm * 0.985,
    );
    if (state.rpm >= targetRpm) {
      controller.shiftHold += ctx.dt;
      const delayNeeded = (1 - skill) * 0.15 + 0.015;
      if (controller.shiftHold >= delayNeeded) {
        wantShift = true;
        controller.shiftHold = 0;
        controller.lastShiftGear = state.gearIndex;
      }
    } else if (state.rpm < targetRpm - 180) {
      controller.shiftHold = 0;
    }
  }
  if (state.shifting) {
    // Keep the "armed" marker for the gear that was requested.
    controller.lastShiftGear = state.gearIndex;
  }

  // ── Tuck ──────────────────────────────────────────────────────────────────
  if (profile.usesTuck && state.speed > 20 && state.gearIndex >= 1 && throttle > 0.7) {
    tuck = true;
  }

  // ── Nitro ─────────────────────────────────────────────────────────────────
  if (
    profile.usesNitro &&
    state.nitroBottlesLeft > 0 &&
    !state.nitroActive &&
    controller.nitroCooldown <= 0 &&
    state.gearIndex >= 1 &&
    state.speed > 11 &&
    throttle > 0.75
  ) {
    const frac = state.distance / Math.max(1, ctx.raceDistance);
    const firstWindow = 0.16 + (1 - skill) * 0.15;
    if (frac >= firstWindow && frac <= 0.92) {
      // If another bottle was already used, wait until later in the run.
      const remainingBottles = state.nitroBottlesLeft;
      const totalBottles = Math.max(1, b.nitroBottles);
      if (remainingBottles === totalBottles || frac > 0.56 || ctx.raceDistance <= 400) {
        wantNitro = true;
      }
    }
  }

  return {
    throttle,
    shift: wantShift,
    tuck,
    nitro: wantNitro,
  };
}
