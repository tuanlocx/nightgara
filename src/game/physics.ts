import type {
  BikeModel,
  BuildDelta,
  BuildStats,
  PartCategory,
  PartEffects,
  PartItem,
  TuningConfig,
  WearState,
} from '../types/bike';
import type { AIProfile, RaceStats, WeatherType } from '../types/race';
import { CATEGORY_META, PART_CATEGORIES, STOCK_PART_IDS } from '../data/parts';
import { DEFAULT_TUNING, DEFAULT_WEAR, TIRE_PRESSURE_MAX, TIRE_PRESSURE_MIN } from '../data/bikes';
import { clamp, clamp01, lerp, roundTo } from '../utils/math';

export const GRAVITY = 9.81;
export const AIR_DENSITY = 1.2;
/** HP = Torque(Nm) * RPM / 7127 (mechanical horsepower, SI torque). */
export const HP_CONSTANT = 7127;
export const BASE_SHIFT_TIME = 0.17;
export const START_HEAT = 24;
export const OVERHEAT_THRESHOLD = 85;
export const WHEELIE_DANGER = 48;
export const WHEELIE_OVER_LIMIT = 0.85;
export const REDLINE_SAFETY = 0.985;

export const WEATHER_GRIP_FACTOR: Record<WeatherType, number> = {
  dry: 1,
  damp: 0.88,
  rain: 0.78,
};
export const WEATHER_COOLING: Record<WeatherType, number> = {
  dry: 1,
  damp: 1.06,
  rain: 1.12,
};

export function weatherGrip(build: BuildStats, weather: WeatherType): number {
  const factor = WEATHER_GRIP_FACTOR[weather];
  if (weather === 'dry') return build.gripDry;
  if (weather === 'damp') return (build.gripDry * 0.55 + build.gripWet * 0.45) * factor;
  return build.gripWet * factor;
}

/** Base crank torque shape normalized around the torque peak. */
export function baseTorqueShape(bike: BikeModel, rpm: number): number {
  const idle = bike.idleRpm;
  const peak = bike.torquePeakRpm;
  const redline = bike.redlineRpm;
  if (rpm <= peak) {
    const t = clamp01((rpm - idle) / Math.max(1, peak - idle));
    return 0.55 + 0.45 * Math.sin((t * Math.PI) / 2);
  }
  const t = clamp((rpm - peak) / Math.max(1, redline - peak), 0, 1.25);
  return Math.max(0.18, 1 - bike.torqueFalloff * Math.pow(t, 1.35));
}

export function baseCrankTorque(bike: BikeModel, rpm: number): number {
  return bike.baseTorqueNm * baseTorqueShape(bike, rpm);
}

function multiplyEffects(effectsList: PartEffects[], key: keyof PartEffects): number {
  let result = 1;
  for (const effects of effectsList) {
    const value = effects[key];
    if (typeof value === 'number') result *= value;
  }
  return result;
}

function sumEffects(effectsList: PartEffects[], key: keyof PartEffects): number {
  let result = 0;
  for (const effects of effectsList) {
    const value = effects[key];
    if (typeof value === 'number') result += value;
  }
  return result;
}

/**
 * Resolve bike + parts + tuning + wear into concrete performance numbers and
 * usable torque curve functions.
 */
export function computeBuildStats(
  bike: BikeModel,
  equipped: Record<PartCategory, string>,
  tuning: TuningConfig,
  wear: WearState,
  catalog: readonly PartItem[],
): BuildStats {
  const catalogMap = new Map(catalog.map((part) => [part.id, part]));
  const effectsList: PartEffects[] = [];
  const partNames = {} as Record<PartCategory, string>;
  for (const category of PART_CATEGORIES) {
    const partId = equipped[category] ?? STOCK_PART_IDS[category];
    const part = catalogMap.get(partId) ?? catalogMap.get(STOCK_PART_IDS[category]);
    if (part) {
      effectsList.push(part.effects);
      partNames[category] = part.name;
    } else {
      partNames[category] = 'Zin';
    }
  }

  const torqueMult = Math.max(0.2, 1 + sumEffects(effectsList, 'torqueMult'));
  const redlineAdd = sumEffects(effectsList, 'redlineAdd');
  const hpPeakShift = sumEffects(effectsList, 'hpPeakShift');
  const weightAdd = sumEffects(effectsList, 'weightAdd');
  const coolingAdd = sumEffects(effectsList, 'coolingAdd');
  const dragMult = multiplyEffects(effectsList, 'dragMult');
  const heatRateMult = multiplyEffects(effectsList, 'heatRateMult');
  const shiftTimeMult = multiplyEffects(effectsList, 'shiftTimeMult');
  const launchGripMult = multiplyEffects(effectsList, 'launchGripMult');
  const wheelieFactorMult = multiplyEffects(effectsList, 'wheelieFactorMult');
  const swingarmLengthFactor = multiplyEffects(effectsList, 'swingarmLengthFactor');
  const gripDryMult = multiplyEffects(effectsList, 'gripDryMult');
  const gripWetMult = multiplyEffects(effectsList, 'gripWetMult');
  const nitroBottles = Math.round(sumEffects(effectsList, 'nitroBottles'));
  const nitroBoostRaw = sumEffects(effectsList, 'nitroBoost');
  const nitroDurationRaw = sumEffects(effectsList, 'nitroDuration');

  // Tuning is normalised defensively so saves created before newer tuning
  // parameters existed keep loading with sensible stock values.
  const afrOffset = clamp(tuning.afrOffset ?? 0, -1, 1);
  const gearRatioOffset = clamp(tuning.gearRatioOffset ?? 0, -1, 1);
  const tirePressurePsi = clamp(tuning.tirePressurePsi ?? 27, TIRE_PRESSURE_MIN, TIRE_PRESSURE_MAX);
  const ignitionTiming = clamp(tuning.ignitionTiming ?? 0, -1, 1);
  const camTimingOffset = clamp(tuning.camTimingOffset ?? 0, -1, 1);
  const clutchEngagement = clamp(tuning.clutchEngagement ?? 0, -1, 1);

  const redlineRpm = bike.redlineRpm + redlineAdd;
  // Cam timing moves both peaks along the rpm axis: low-end cam -> earlier peaks,
  // top-end cam -> later peaks with more over-rev headroom.
  const camPeakShift = Math.round(bike.torquePeakRpm * 0.05 * camTimingOffset);
  const torquePeakRpm = Math.round(
    bike.torquePeakRpm + hpPeakShift * 0.35 + redlineAdd * 0.12 + camPeakShift,
  );
  const hpPeakRpm = clamp(
    Math.round(bike.hpPeakRpm + hpPeakShift + redlineAdd * 0.32 + camPeakShift * 1.15),
    Math.round(bike.hpPeakRpm * 0.86),
    redlineRpm - 250,
  );

  const afrPowerSlope = afrOffset >= 0 ? 0.07 : 0.045;
  const afrPowerMult = 1 + afrPowerSlope * afrOffset;
  const afrHeatMult = afrOffset >= 0 ? 1 + 0.5 * afrOffset : 1 + 0.25 * afrOffset;
  // Ignition advance makes heat; retarding cools the engine. Cam top-end adds a
  // touch of heat at high revs.
  const ignitionHeatMult =
    (ignitionTiming >= 0 ? 1 + 0.34 * ignitionTiming : 1 + 0.14 * ignitionTiming) *
    (1 + 0.06 * camTimingOffset);
  // Early clutch bite = harder launch (and more wheelie/spin risk).
  const clutchBite = 1 - clutchEngagement * 0.12;
  const wearPowerFactor = 0.65 + 0.35 * clamp01(wear.engineHealth / 100);
  const gripHealthFactor = 0.65 + 0.35 * clamp01(wear.tireHealth / 100);
  const pressureGripFactor = 1 + (27 - tirePressurePsi) * 0.007;

  const torqueAt = (rpm: number): number => {
    const highRpm = clamp01((rpm - bike.idleRpm) / Math.max(1, redlineRpm - bike.idleRpm));
    const afrHere = 1 + afrPowerSlope * afrOffset * (0.7 + 0.3 * highRpm);
    // Ignition: advance helps low/mid rpm, but extreme advance knocks at the top;
    // retarding gives up low-end for a little extra top-end and cooler running.
    const ignitionHere = 1 + ignitionTiming * (0.065 - 0.095 * Math.pow(highRpm, 2.2));
    // Cam profile: trade low-rpm torque for top-end breathing (or vice versa).
    const camHere = 1 + camTimingOffset * 0.04 * (highRpm * 2 - 1);
    // Cam timing also shifts the torque curve along the rpm axis.
    const camRpm = rpm * (1 - camTimingOffset * 0.055);
    const rpmForShape = camRpm > redlineRpm ? redlineRpm + (camRpm - redlineRpm) * 0.4 : camRpm;
    const base = bike.baseTorqueNm * baseTorqueShape({ ...bike, torquePeakRpm, redlineRpm: bike.redlineRpm + redlineAdd }, rpmForShape);
    return Math.max(0, base * torqueMult * afrHere * ignitionHere * camHere * wearPowerFactor);
  };

  const launchMinRpm = Math.round(torquePeakRpm * (0.66 - 0.035 * clutchEngagement));
  const launchMaxRpm = Math.round(
    Math.min(torquePeakRpm * (0.94 - 0.03 * clutchEngagement), redlineRpm * 0.82),
  );
  const shiftMinRpm = Math.round(hpPeakRpm * 0.88);
  const shiftMaxRpm = Math.round(redlineRpm * REDLINE_SAFETY);
  const maxGaugeRpm = Math.round(redlineRpm * 1.06);

  const finalDrive = bike.finalDrive * (1 + gearRatioOffset * 0.15);
  const weightKg = Math.max(70, bike.weightKg + weightAdd);
  const dragCd = bike.dragCd * dragMult;
  const gripDry = 0.95 * gripDryMult * gripHealthFactor * pressureGripFactor;
  const gripWet = 0.78 * gripWetMult * gripHealthFactor * pressureGripFactor;
  const clutchHealthFactor = 1 + (1 - clamp01(wear.clutchHealth / 100)) * 0.85;
  const shiftTime = BASE_SHIFT_TIME * shiftTimeMult * clutchHealthFactor;
  const coolingMult = 1 + coolingAdd;
  const nitroBoost = nitroBottles > 0 ? Math.max(1.15, nitroBoostRaw) : 1;
  const nitroDuration = nitroBottles > 0 ? Math.max(1, nitroDurationRaw) : 0;

  const stats: BuildStats = {
    bikeId: bike.id,
    bikeName: bike.name,
    maxHp: 0,
    maxTorqueNm: 0,
    torquePeakRpm,
    hpPeakRpm,
    redlineRpm,
    idleRpm: bike.idleRpm,
    launchMinRpm,
    launchMaxRpm,
    shiftMinRpm,
    shiftMaxRpm,
    maxGaugeRpm,
    torqueAt,
    torqueMult,
    afrOffset,
    tirePressurePsi,
    ignitionTiming,
    camTimingOffset,
    clutchEngagement,
    afrPowerMult,
    afrHeatMult,
    ignitionHeatMult,
    clutchBite,
    gearRatios: [...bike.gearRatios],
    finalDrive,
    gearCount: bike.gears,
    weightKg,
    wheelRadiusM: bike.wheelRadiusM,
    dragCd,
    frontalAreaM2: bike.frontalAreaM2,
    gripDry,
    gripWet,
    gripHealthFactor,
    coolingMult,
    heatRateMult,
    nitroBottles,
    nitroBoost,
    nitroDuration,
    shiftTime,
    launchGripMult,
    // Early clutch bite amplifies wheelie tendency; late slip tames it.
    wheelieFactor: bike.wheelieFactor * wheelieFactorMult * (1 + (clutchBite - 1) * 0.9),
    swingarmLengthFactor,
    driveEfficiency: 0.9,
    engineHealth: wear.engineHealth,
    tireHealth: wear.tireHealth,
    clutchHealth: wear.clutchHealth,
    topSpeedEstimateKmh: 0,
    gripEstimatePct: 0,
    heatStabilityPct: 0,
    partNames,
  };
  return finalizeBuildStats(stats);
}

/** Recalculate derived values (peaks, top speed estimate, stability index). */
export function finalizeBuildStats(stats: BuildStats): BuildStats {
  let maxHp = 0;
  let maxTorqueNm = 0;
  const start = Math.max(800, stats.idleRpm);
  for (let rpm = start; rpm <= stats.redlineRpm; rpm += 50) {
    const tq = stats.torqueAt(rpm);
    if (tq > maxTorqueNm) maxTorqueNm = tq;
    const hp = (tq * rpm) / HP_CONSTANT;
    if (hp > maxHp) maxHp = hp;
  }
  stats.maxHp = roundTo(maxHp, 2);
  stats.maxTorqueNm = roundTo(maxTorqueNm, 2);
  stats.launchMinRpm = Math.round(stats.torquePeakRpm * (0.66 - 0.035 * stats.clutchEngagement));
  stats.launchMaxRpm = Math.round(
    Math.min(stats.torquePeakRpm * (0.94 - 0.03 * stats.clutchEngagement), stats.redlineRpm * 0.82),
  );
  stats.shiftMinRpm = Math.round(stats.hpPeakRpm * 0.88);
  stats.shiftMaxRpm = Math.round(stats.redlineRpm * REDLINE_SAFETY);
  stats.maxGaugeRpm = Math.round(stats.redlineRpm * 1.06);
  stats.topSpeedEstimateKmh = roundTo(estimateTopSpeedKmh(stats), 1);
  stats.gripEstimatePct = roundTo(stats.gripDry * 100, 1);
  stats.heatStabilityPct = roundTo(estimateHeatStability(stats), 0);
  return stats;
}

/** Estimate top speed (km/h) with rider tucked, by matching drive force to drag. */
export function estimateTopSpeedKmh(stats: BuildStats): number {
  const circumference = 2 * Math.PI * stats.wheelRadiusM;
  const crr = 0.0125 * (1 + (27 - stats.tirePressurePsi) * 0.02);
  const rolling = crr * stats.weightKg * GRAVITY;
  let bestV = 0;
  for (let gear = 0; gear < stats.gearCount; gear += 1) {
    const totalRatio = stats.gearRatios[gear] * stats.finalDrive;
    for (let v = 1; v <= 115; v += 0.25) {
      const rpm = (v / circumference) * 60 * totalRatio;
      if (rpm > stats.redlineRpm) break;
      if (rpm < stats.idleRpm) continue;
      const wheelForce = (stats.torqueAt(rpm) * totalRatio * stats.driveEfficiency) / stats.wheelRadiusM;
      const drag = 0.5 * AIR_DENSITY * stats.dragCd * stats.frontalAreaM2 * 0.74 * v * v;
      if (wheelForce >= drag + rolling) {
        if (v > bestV) bestV = v;
      }
    }
  }
  return bestV * 3.6;
}

export function estimateHeatStability(stats: BuildStats): number {
  const rpmRatio = 0.92;
  const heatGen =
    (2.5 + 8 * Math.pow(rpmRatio, 3)) * stats.heatRateMult * stats.afrHeatMult * stats.ignitionHeatMult;
  const cooling = (3.0 + 30 * 0.1) * stats.coolingMult;
  return clamp((cooling / Math.max(0.1, heatGen)) * 100, 0, 100);
}

export function computeBuildDelta(before: BuildStats, after: BuildStats): BuildDelta {
  return {
    hp: after.maxHp - before.maxHp,
    torque: after.maxTorqueNm - before.maxTorqueNm,
    weightKg: after.weightKg - before.weightKg,
    topSpeedKmh: after.topSpeedEstimateKmh - before.topSpeedEstimateKmh,
    gripPct: after.gripEstimatePct - before.gripEstimatePct,
    heatStability: after.heatStabilityPct - before.heatStabilityPct,
    shiftTimeMs: (after.shiftTime - before.shiftTime) * 1000,
    redlineRpm: after.redlineRpm - before.redlineRpm,
  };
}

/** Build an AI rival from a stock bike + difficulty modifiers. */
export function createRivalBuild(
  bike: BikeModel,
  config: {
    powerMult: number;
    weightMult: number;
    redlineAdd: number;
    gripMult: number;
    nitroBottles: number;
    nitroBoost: number;
    skill: number;
  },
): BuildStats {
  const baseEquipped = { ...STOCK_PART_IDS };
  const stock = computeBuildStats(
    bike,
    baseEquipped,
    { ...DEFAULT_TUNING },
    { ...DEFAULT_WEAR },
    [],
  );
  const powerMult = config.powerMult;
  const stockTorqueAt = stock.torqueAt;
  stock.torqueAt = (rpm: number) => stockTorqueAt(rpm) * powerMult;
  stock.torqueMult *= powerMult;
  stock.redlineRpm = bike.redlineRpm + config.redlineAdd;
  stock.hpPeakRpm = clamp(
    Math.round(bike.hpPeakRpm + config.redlineAdd * 0.32),
    bike.hpPeakRpm,
    stock.redlineRpm - 250,
  );
  stock.torquePeakRpm = bike.torquePeakRpm + Math.round(config.redlineAdd * 0.12);
  stock.weightKg = Math.max(70, Math.round(bike.weightKg * config.weightMult));
  stock.gripDry = 0.95 * config.gripMult;
  stock.gripWet = 0.78 * config.gripMult;
  stock.nitroBottles = config.nitroBottles;
  stock.nitroBoost = config.nitroBottles > 0 ? config.nitroBoost : 1;
  stock.nitroDuration = config.nitroBottles > 0 ? 3.0 : 0;
  stock.shiftTime = Math.max(0.07, BASE_SHIFT_TIME * (1 - 0.38 * config.skill));
  stock.launchGripMult = 1 + 0.06 * config.skill;
  stock.coolingMult = 1.15 + 0.35 * config.skill;
  stock.heatRateMult = 0.96;
  stock.partNames = {
    engine: `Động cơ ${Math.round(powerMult * 100)}%`,
    exhaust: 'Full system',
    ecu: 'ECU Race',
    clutch: 'Nồi chống trượt',
    tires: 'Lốp đấu',
    swingarm: 'Gắp cân bằng',
    cooling: 'Két nước lớn',
    nitro: config.nitroBottles > 0 ? `NOS x${config.nitroBottles}` : 'Không NOS',
    aero: 'Body kit',
  };
  return finalizeBuildStats(stock);
}

export function defaultAIProfile(overrides: Partial<AIProfile> = {}): AIProfile {
  return {
    skill: 0.5,
    reaction: 0.25,
    shiftBias: 0.35,
    shiftJitterRpm: 150,
    usesTuck: false,
    usesNitro: false,
    launchTargetFactor: 0.8,
    wheelieSafeAngle: 34,
    ...overrides,
  };
}

export function getCategoryLabel(category: PartCategory): string {
  return CATEGORY_META[category].label;
}

// ─────────────────────────────────────────────────────────────────────────────
// Racer runtime simulation
// ─────────────────────────────────────────────────────────────────────────────

export interface PhysicsInput {
  throttle: number;
  shift: boolean;
  tuck: boolean;
  nitro: boolean;
}

export type PhysicsEventType =
  | 'perfectStart'
  | 'goodStart'
  | 'badStart'
  | 'shiftPerfect'
  | 'shiftGood'
  | 'shiftEarly'
  | 'shiftOverrev'
  | 'backfire'
  | 'nitroStart'
  | 'wheelspinStart'
  | 'wheelieDanger'
  | 'wheelieOver'
  | 'overheat'
  | 'dnf'
  | 'finish';

export interface PhysicsEvent {
  type: PhysicsEventType;
  racerId: string;
  isPlayer: boolean;
  value?: number;
  text?: string;
  subtext?: string;
}

export interface RacerRuntime {
  id: string;
  name: string;
  isPlayer: boolean;
  isGhost: boolean;
  build: BuildStats;
  distance: number;
  speed: number;
  rpm: number;
  /** -1 = neutral (before launch), 0..gearCount-1 = engaged gear. */
  gearIndex: number;
  heat: number;
  wheelieAngle: number;
  tucking: boolean;
  nitroBottlesLeft: number;
  nitroActive: boolean;
  nitroRemaining: number;
  shiftTimer: number;
  pendingGear: number;
  shifting: boolean;
  finished: boolean;
  finishTimeMs: number | null;
  dnf: boolean;
  trapSpeedMs: number;
  // style / combos
  launchBoostTimer: number;
  launchBoostMult: number;
  shiftBoostTimer: number;
  shiftBoostMult: number;
  // telemetry accumulators
  wheelspinTime: number;
  wheelieScore: number;
  wheelieOvers: number;
  perfectShifts: number;
  currentPerfectStreak: number;
  bestPerfectStreak: number;
  shifts: number;
  overRevTime: number;
  nosTime: number;
  heatOver85Time: number;
  maxSpeed: number;
  maxHeat: number;
  maxWheelieAngle: number;
  wheelieOverTimer: number;
  spinning: boolean;
  spinAmount: number;
  startQuality: 'perfect' | 'good' | 'bad' | null;
  perfectStartFlag: boolean;
  overheatWarned: boolean;
  wheelspinCooldown: number;
  gearShiftLock: number;
  // AI bookkeeping lives beside runtime to keep physics pure
  aiShiftDelay: number;
  aiShiftArmed: boolean;
  aiThrottleLift: number;
}

export function createRacerRuntime(
  id: string,
  name: string,
  isPlayer: boolean,
  build: BuildStats,
): RacerRuntime {
  return {
    id,
    name,
    isPlayer,
    isGhost: false,
    build,
    distance: 0,
    speed: 0,
    rpm: build.idleRpm,
    gearIndex: -1,
    heat: START_HEAT,
    wheelieAngle: 0,
    tucking: false,
    nitroBottlesLeft: build.nitroBottles,
    nitroActive: false,
    nitroRemaining: 0,
    shiftTimer: 0,
    pendingGear: 0,
    shifting: false,
    finished: false,
    finishTimeMs: null,
    dnf: false,
    trapSpeedMs: 0,
    launchBoostTimer: 0,
    launchBoostMult: 1,
    shiftBoostTimer: 0,
    shiftBoostMult: 1,
    wheelspinTime: 0,
    wheelieScore: 0,
    wheelieOvers: 0,
    perfectShifts: 0,
    currentPerfectStreak: 0,
    bestPerfectStreak: 0,
    shifts: 0,
    overRevTime: 0,
    nosTime: 0,
    heatOver85Time: 0,
    maxSpeed: 0,
    maxHeat: START_HEAT,
    maxWheelieAngle: 0,
    wheelieOverTimer: 0,
    spinning: false,
    spinAmount: 0,
    startQuality: null,
    perfectStartFlag: false,
    overheatWarned: false,
    wheelspinCooldown: 0,
    gearShiftLock: 0,
    aiShiftDelay: 0,
    aiShiftArmed: false,
    aiThrottleLift: 0,
  };
}

/** Free-rev the engine during the countdown before the clutch is dropped. */
export function stepCountdownRev(state: RacerRuntime, throttle: number, dt: number): void {
  const b = state.build;
  const clamped = clamp01(throttle);
  const target = b.idleRpm + clamped * (b.redlineRpm * 0.96 - b.idleRpm);
  const rate = target > state.rpm ? 6800 : 5200;
  const diff = target - state.rpm;
  if (Math.abs(diff) <= rate * dt) state.rpm = target;
  else state.rpm += Math.sign(diff) * rate * dt;
  state.rpm = clamp(state.rpm, b.idleRpm, b.redlineRpm * 1.01);
  state.tucking = false;
  state.spinning = false;
  state.spinAmount = 0;
  state.heat = START_HEAT;
}

/** Drop the clutch at GO and grade the launch. */
export function launchRacer(
  state: RacerRuntime,
  throttleHeld: number,
  events: PhysicsEvent[],
): void {
  const b = state.build;
  if (state.gearIndex >= 0 || state.finished || state.dnf) return;
  const throttle = clamp01(throttleHeld);
  const rpm = state.rpm;
  let quality: 'perfect' | 'good' | 'bad' = 'bad';
  let speed = 0.7;
  let subtext = '';
  // Clutch engagement tuning scales how aggressively the clutch bites at GO:
  // early bite = stronger shove (and more wheelie/spin), late slip = gentler.
  const bite = clamp(b.clutchBite ?? 1, 0.8, 1.2);
  const biteDelta = bite - 1;

  if (throttle < 0.15) {
    quality = 'bad';
    speed = 0.35;
    subtext = 'TRỄ GA • HỤT ĐÀ';
  } else if (rpm >= b.launchMinRpm && rpm <= b.launchMaxRpm) {
    quality = 'perfect';
    speed = 3.4 * bite;
    state.perfectStartFlag = true;
    state.launchBoostTimer = 1.15;
    state.launchBoostMult = 1 + 0.09 + biteDelta * 0.55;
    subtext = biteDelta > 0.03 ? 'PERFECT START! • NỒI BẮT GẮT' : 'PERFECT START!';
  } else if (rpm >= b.launchMinRpm * 0.84 && rpm <= b.launchMaxRpm * 1.1) {
    quality = 'good';
    speed = 2.2 * bite;
    state.launchBoostTimer = 0.5;
    state.launchBoostMult = 1 + 0.03 + biteDelta * 0.4;
    subtext = rpm < b.launchMinRpm ? 'HƠI THẤP TUA' : 'HƠI CAO TUA';
  } else {
    quality = 'bad';
    speed = 0.75;
    if (rpm > b.launchMaxRpm * 1.1) {
      state.heat = Math.min(100, state.heat + 5);
      subtext = 'QUÁ TUA • BỐC KHÓI';
    } else {
      subtext = 'THIẾU TUA • HỤT ĐÀ';
    }
  }

  state.startQuality = quality;
  state.gearIndex = 0;
  state.speed = speed;
  state.tucking = false;
  events.push({
    type: quality === 'perfect' ? 'perfectStart' : quality === 'good' ? 'goodStart' : 'badStart',
    racerId: state.id,
    isPlayer: state.isPlayer,
    text: quality === 'perfect' ? 'PERFECT START!' : quality === 'good' ? 'GOOD START' : 'BAD START',
    subtext,
  });
  if (quality === 'perfect') events.push({ type: 'backfire', racerId: state.id, isPlayer: state.isPlayer });
}

function rpmAtSpeed(state: RacerRuntime, speed: number, gearIndex: number): number {
  const b = state.build;
  const circumference = 2 * Math.PI * b.wheelRadiusM;
  const ratio = b.gearRatios[gearIndex] * b.finalDrive;
  return (Math.max(0, speed) / circumference) * 60 * ratio;
}

function gearTopSpeed(state: RacerRuntime, gearIndex: number): number {
  const b = state.build;
  const circumference = 2 * Math.PI * b.wheelRadiusM;
  const ratio = b.gearRatios[gearIndex] * b.finalDrive;
  return ((b.redlineRpm / 60) * circumference) / ratio;
}

export function tryRequestShift(state: RacerRuntime, events: PhysicsEvent[]): boolean {
  const b = state.build;
  if (state.finished || state.dnf || state.gearIndex < 0 || state.shifting) return false;
  if (state.gearIndex >= b.gearCount - 1) return false;
  if (state.shiftTimer > 0) return false;

  const rpm = state.rpm;
  state.shifts += 1;
  state.pendingGear = state.gearIndex + 1;
  state.shiftTimer = b.shiftTime;
  state.shifting = true;
  state.aiShiftArmed = false;
  state.aiShiftDelay = 0;

  if (rpm < b.shiftMinRpm) {
    state.currentPerfectStreak = 0;
    const severe = rpm < b.shiftMinRpm * 0.72;
    events.push({
      type: 'shiftEarly',
      racerId: state.id,
      isPlayer: state.isPlayer,
      text: severe ? 'SANG SỚM!' : 'HỤT TUA',
      subtext: severe ? 'HỤT TUA • MẤT ĐÀ' : 'Sang sớm một nhịp',
    });
    return true;
  }
  if (rpm > b.shiftMaxRpm) {
    state.currentPerfectStreak = 0;
    state.heat = Math.min(100, state.heat + 4.5);
    state.overRevTime += 0.35;
    events.push({
      type: 'shiftOverrev',
      racerId: state.id,
      isPlayer: state.isPlayer,
      text: 'QUÁ TUA!',
      subtext: 'OVER-REV • MÁY NÓNG',
    });
    return true;
  }
  state.perfectShifts += 1;
  state.currentPerfectStreak += 1;
  state.bestPerfectStreak = Math.max(state.bestPerfectStreak, state.currentPerfectStreak);
  state.shiftBoostTimer = 0.85;
  state.shiftBoostMult = 1 + 0.07 + Math.min(0.03, 0.01 * state.currentPerfectStreak);
  events.push({
    type: 'shiftPerfect',
    racerId: state.id,
    isPlayer: state.isPlayer,
    text: 'PERFECT SHIFT!',
    subtext: state.currentPerfectStreak > 1 ? `CHUỖI x${state.currentPerfectStreak}` : undefined,
  });
  events.push({ type: 'backfire', racerId: state.id, isPlayer: state.isPlayer });
  return true;
}

export interface StepContext {
  weather: WeatherType;
  raceDistance: number;
  raceTimeMs: number;
  events: PhysicsEvent[];
  /** Optional margin (m) before finish line where the finish triggers. */
  finishOffset?: number;
}

/**
 * Advance one racer by dt seconds (intended fixed step ~1/120s).
 */
export function stepRacer(state: RacerRuntime, input: PhysicsInput, dt: number, ctx: StepContext): void {
  if (state.finished || state.dnf) return;
  const b = state.build;
  const { events, weather } = ctx;
  state.wheelspinCooldown = Math.max(0, state.wheelspinCooldown - dt);
  state.gearShiftLock = Math.max(0, state.gearShiftLock - dt);

  if (input.shift) {
    tryRequestShift(state, events);
  }

  // Timers
  state.launchBoostTimer = Math.max(0, state.launchBoostTimer - dt);
  state.shiftBoostTimer = Math.max(0, state.shiftBoostTimer - dt);
  if (state.nitroActive) {
    state.nitroRemaining -= dt;
    state.nosTime += dt;
    if (state.nitroRemaining <= 0) {
      state.nitroActive = false;
      state.nitroRemaining = 0;
    }
  }

  const throttle = clamp01(input.throttle);
  const circumference = 2 * Math.PI * b.wheelRadiusM;
  let driveForce = 0;
  let limiterActive = false;
  let overRevNow = false;

  // ── Gear shift clutch-in phase ────────────────────────────────────────────
  if (state.shifting) {
    state.shiftTimer -= dt;
    const targetRpm = Math.max(b.idleRpm, rpmAtSpeed(state, state.speed, state.pendingGear));
    state.rpm = lerp(state.rpm, Math.min(b.redlineRpm, targetRpm), clamp01(dt * 16));
    state.tucking = false;
    if (state.shiftTimer <= 0) {
      state.shifting = false;
      state.shiftTimer = 0;
      state.gearIndex = state.pendingGear;
      state.rpm = Math.max(b.idleRpm, Math.min(b.redlineRpm, targetRpm));
    }
  } else {
    // Determine current RPM from the wheel (or clutch slip in first gear).
    const wheelRpm = rpmAtSpeed(state, state.speed, Math.max(0, state.gearIndex));
    const slipping =
      state.gearIndex === 0 &&
      state.speed < 8.5 &&
      wheelRpm < state.rpm - 40 &&
      throttle > 0.04;
    if (slipping) {
      const revRate = throttle > 0.3 ? 8200 * throttle : 6200 * throttle;
      state.rpm = clamp(
        state.rpm + revRate * dt,
        Math.max(b.idleRpm, wheelRpm),
        b.redlineRpm * 1.025,
      );
    } else if (state.gearIndex === 0 && state.speed < 8.5 && throttle <= 0.04) {
      state.rpm = Math.max(wheelRpm, lerp(state.rpm, b.idleRpm, clamp01(dt * 4)));
      state.rpm = Math.max(state.rpm, b.idleRpm);
    } else {
      state.rpm = Math.max(wheelRpm, b.idleRpm);
    }

    if (state.rpm > b.redlineRpm) {
      limiterActive = true;
      state.rpm = b.redlineRpm;
    }

    // Tucking only works at speed
    state.tucking = input.tuck && state.speed > 7 && throttle > 0.2 && state.rpm < b.redlineRpm * 0.98;

    // Limiter / over-rev accounting
    if (state.rpm > b.shiftMaxRpm && throttle > 0.2) {
      overRevNow = true;
      state.overRevTime += dt;
    }
    if (limiterActive) {
      // heat from bouncing off the limiter
      state.heat = Math.min(100, state.heat + 2.6 * dt);
    }

    // ── Nitro activation ────────────────────────────────────────────────────
    if (
      input.nitro &&
      !state.nitroActive &&
      state.nitroBottlesLeft > 0 &&
      state.gearIndex >= 0 &&
      throttle > 0.1
    ) {
      state.nitroBottlesLeft -= 1;
      state.nitroActive = true;
      state.nitroRemaining = b.nitroDuration;
      events.push({
        type: 'nitroStart',
        racerId: state.id,
        isPlayer: state.isPlayer,
        text: 'NOS!',
      });
    }

    // ── Drive force ─────────────────────────────────────────────────────────
    const ratio = b.gearRatios[Math.max(0, state.gearIndex)] * b.finalDrive;
    const heatPowerPenalty = 1 - 0.12 * clamp01((state.heat - OVERHEAT_THRESHOLD) / (100 - OVERHEAT_THRESHOLD));
    let torque = b.torqueAt(state.rpm) * throttle;
    if (limiterActive) torque *= 0.04;
    if (state.launchBoostTimer > 0) torque *= state.launchBoostMult;
    if (state.shiftBoostTimer > 0) torque *= state.shiftBoostMult;
    if (state.nitroActive) torque *= b.nitroBoost;
    driveForce = ((torque * ratio * b.driveEfficiency) / b.wheelRadiusM) * heatPowerPenalty;

    // Rolling resistance & aerodynamic drag
    const mu = weatherGrip(b, weather);
    const crr = 0.0125 * (1 + (27 - b.tirePressurePsi) * 0.02);
    const rolling = crr * b.weightKg * GRAVITY * (state.speed > 0.05 ? 1 : 0);
    const dragFactor = state.tucking ? 0.72 : 1;
    const dragForce = 0.5 * AIR_DENSITY * b.dragCd * b.frontalAreaM2 * dragFactor * state.speed * state.speed;

    // Traction limit — rear carries slightly more load at launch
    const launchZone = state.distance < 18 && state.gearIndex <= 1;
    const tractionLimit =
      mu * b.weightKg * GRAVITY * 1.04 * (launchZone ? b.launchGripMult : 1);
    let usedForce = driveForce;

    if (driveForce > tractionLimit && state.speed > 0.2) {
      const excess = driveForce / Math.max(1, tractionLimit) - 1;
      const targetSpin = clamp(excess + 0.08, 0.08, 1.5);
      state.spinAmount = lerp(state.spinAmount, targetSpin, clamp01(dt * 14));
      if (!state.spinning) {
        state.spinning = true;
        if (state.wheelspinCooldown <= 0) {
          state.wheelspinCooldown = 0.7;
          events.push({
            type: 'wheelspinStart',
            racerId: state.id,
            isPlayer: state.isPlayer,
            text: 'WHEELSPIN!',
            subtext: 'Trượt bánh • Bám đường kém',
          });
        }
      }
      // Spinning tire loses a chunk of traction; more spin = less drive
      usedForce = tractionLimit * (0.86 - 0.1 * clamp01(state.spinAmount));
    } else {
      state.spinAmount = lerp(state.spinAmount, 0, clamp01(dt * 9));
      if (state.spinAmount < 0.03) {
        state.spinAmount = 0;
        state.spinning = false;
      }
      if (driveForce > 0 && state.speed > 1 && state.spinAmount === 0) {
        state.spinning = false;
      }
    }
    // Low-speed launch traction (prevents infinite spin at v≈0)
    if (state.speed <= 0.2 && driveForce > 0) {
      usedForce = Math.min(driveForce, tractionLimit * 0.92);
    }
    if (state.spinning) {
      state.wheelspinTime += dt;
    }

    // ── Wheelie physics ─────────────────────────────────────────────────────
    const thrustRatio = usedForce / (b.weightKg * GRAVITY);
    let targetWheelie = 0;
    if (
      (state.gearIndex === 0 || state.gearIndex === 1) &&
      state.speed > 0.8 &&
      state.wheelieOverTimer <= 0 &&
      throttle > 0.25 &&
      !limiterActive
    ) {
      const threshold = 0.72;
      if (thrustRatio > threshold) {
        targetWheelie = clamp((thrustRatio - threshold) * 82, 0, 82) * b.wheelieFactor;
        if (state.tucking) targetWheelie *= 0.82;
      }
    }
    if (throttle < 0.18 || state.gearIndex > 1) targetWheelie = 0;
    const approachRate = targetWheelie > state.wheelieAngle ? 58 : 105;
    const delta = targetWheelie - state.wheelieAngle;
    const step = approachRate * dt;
    state.wheelieAngle += Math.abs(delta) <= step ? delta : Math.sign(delta) * step;
    state.wheelieAngle = clamp(state.wheelieAngle, 0, 86);

    if (state.wheelieAngle >= WHEELIE_DANGER) {
      state.wheelieOverTimer += dt;
      usedForce *= 0.86;
      if (state.wheelieOverTimer > WHEELIE_OVER_LIMIT) {
        state.wheelieOverTimer = 0;
        state.wheelieOvers += 1;
        state.wheelieAngle *= 0.35;
        state.speed *= 0.88;
        state.heat = Math.min(100, state.heat + 2);
        events.push({
          type: 'wheelieOver',
          racerId: state.id,
          isPlayer: state.isPlayer,
          text: 'WHEELIE OVER!',
          subtext: 'Mất lái nhẹ • Nhả ga hoặc lên số!',
        });
      }
    } else {
      state.wheelieOverTimer = Math.max(0, state.wheelieOverTimer - dt * 1.6);
    }
    if (state.wheelieAngle >= 5 && state.wheelieAngle <= 25) {
      state.wheelieScore += dt * (0.8 + state.wheelieAngle / 25);
    }
    state.maxWheelieAngle = Math.max(state.maxWheelieAngle, state.wheelieAngle);

    // Engine braking when off throttle
    let engineBrake = 0;
    if (throttle < 0.06 && state.gearIndex >= 0 && !state.shifting) {
      engineBrake = (b.torqueAt(state.rpm) * ratio * 0.08) / b.wheelRadiusM + 8;
    }

    // ── Integrate ───────────────────────────────────────────────────────────
    const netForce = usedForce - dragForce - rolling - engineBrake;
    let accel = netForce / b.weightKg;
    if (state.speed <= 0.01 && accel < 0) accel = 0;
    const prevSpeed = state.speed;
    state.speed = Math.max(0, state.speed + accel * dt);
    // Avoid negative creep
    if (state.speed < 0.02 && usedForce <= 0) state.speed = 0;
    state.distance += ((prevSpeed + state.speed) / 2) * dt;
    state.maxSpeed = Math.max(state.maxSpeed, state.speed);

    // ── Heat model ──────────────────────────────────────────────────────────
    const rpmRatio = clamp(state.rpm / b.redlineRpm, 0, 1.1);
    const heatGen =
      (2.5 + 8 * Math.pow(rpmRatio, 3) * (0.55 + 0.45 * throttle)) *
      b.heatRateMult *
      b.afrHeatMult *
      (b.ignitionHeatMult ?? 1) *
      (state.nitroActive ? 1.38 : 1) *
      (overRevNow ? 1.12 : 1);
    const cooling = (3.0 + state.speed * 0.1) * b.coolingMult * WEATHER_COOLING[weather];
    state.heat = clamp(state.heat + (heatGen - cooling) * dt, 16, 100);
    state.maxHeat = Math.max(state.maxHeat, state.heat);

    if (state.heat >= OVERHEAT_THRESHOLD) {
      state.heatOver85Time += dt;
      if (!state.overheatWarned) {
        state.overheatWarned = true;
        events.push({
          type: 'overheat',
          racerId: state.id,
          isPlayer: state.isPlayer,
          text: 'QUÁ NHIỆT!',
          subtext: 'Máy quá nóng • Giảm ga hoặc tuck gió',
        });
      }
    } else if (state.heat < OVERHEAT_THRESHOLD - 6) {
      state.overheatWarned = false;
    }

    if (state.heat >= 100) {
      state.heat = 100;
      state.dnf = true;
      state.speed = 0;
      state.rpm = b.idleRpm;
      state.nitroActive = false;
      state.spinning = false;
      state.spinAmount = 0;
      events.push({
        type: 'dnf',
        racerId: state.id,
        isPlayer: state.isPlayer,
        text: 'LỘT DÊN!',
        subtext: 'Quá nhiệt • DNF',
      });
      return;
    }
  }

  // ── Finish line ─────────────────────────────────────────────────────────────
  const finishDistance = ctx.raceDistance - (ctx.finishOffset ?? 0);
  if (state.distance >= finishDistance && !state.finished && !state.dnf) {
    state.finished = true;
    state.finishTimeMs = ctx.raceTimeMs;
    state.trapSpeedMs = state.speed;
    state.nitroActive = false;
    events.push({
      type: 'finish',
      racerId: state.id,
      isPlayer: state.isPlayer,
      text: state.isPlayer ? 'FINISH!' : `${state.name} VỀ ĐÍCH`,
    });
  }
  void circumference;
  void gearTopSpeed;
}

export function runtimeToRaceStats(state: RacerRuntime): RaceStats {
  return {
    maxSpeedKmh: state.maxSpeed * 3.6,
    maxHeat: state.maxHeat,
    heatOver85Time: state.heatOver85Time,
    wheelspinTime: state.wheelspinTime,
    perfectShifts: state.perfectShifts,
    bestPerfectStreak: state.bestPerfectStreak,
    perfectStart: state.perfectStartFlag,
    startQuality: state.startQuality ?? 'bad',
    wheelieScore: state.wheelieScore,
    maxWheelieAngle: state.maxWheelieAngle,
    wheelieOvers: state.wheelieOvers,
    nosTime: state.nosTime,
    shifts: state.shifts,
    overRevTime: state.overRevTime,
  };
}

export interface WearDelta {
  engine: number;
  tire: number;
  clutch: number;
}

/** Natural wear caused by a race, amplified by abuse (spin, over-rev, NOS, heat). */
export function computeWearDelta(
  state: RacerRuntime,
  distance: number,
  weather: WeatherType,
): WearDelta {
  const distFactor = distance / 400;
  const engine =
    0.9 +
    distFactor * 1.25 +
    state.overRevTime * 0.85 +
    state.nosTime * 1.0 +
    state.heatOver85Time * 0.32 +
    Math.max(0, state.maxHeat - OVERHEAT_THRESHOLD) * 0.07 +
    (state.dnf ? 16 : 0);
  const tire =
    1.25 +
    distFactor * 1.85 +
    state.wheelspinTime * 1.45 +
    state.wheelieOvers * 0.8 +
    (weather === 'rain' ? 0.6 : 0) +
    (weather === 'damp' ? 0.25 : 0);
  const missedShifts = Math.max(0, state.shifts - state.perfectShifts);
  const clutch =
    0.85 +
    state.shifts * 0.16 +
    missedShifts * 0.14 +
    (state.startQuality === 'bad' ? 2.0 : state.startQuality === 'good' ? 0.5 : 0) +
    state.wheelieOvers * 1.4 +
    (state.shiftBoostTimer > 0 ? 0 : 0);
  return {
    engine: roundTo(clamp(engine, 0, 45), 1),
    tire: roundTo(clamp(tire, 0, 45), 1),
    clutch: roundTo(clamp(clutch, 0, 45), 1),
  };
}

export const REPAIR_FULL_COST = {
  engine: 1_200_000,
  tire: 450_000,
  clutch: 550_000,
} as const;

export interface RepairQuote {
  engine: number;
  tire: number;
  clutch: number;
  total: number;
  bundle: number;
}

export function computeRepairQuote(bike: BikeModel, wear: WearState): RepairQuote {
  const calc = (missingPct: number, base: number): number => {
    if (missingPct <= 0.05) return 0;
    const raw = (missingPct / 100) * base * bike.repairCostFactor;
    return Math.round(raw / 10_000) * 10_000;
  };
  const engine = calc(100 - wear.engineHealth, REPAIR_FULL_COST.engine);
  const tire = calc(100 - wear.tireHealth, REPAIR_FULL_COST.tire);
  const clutch = calc(100 - wear.clutchHealth, REPAIR_FULL_COST.clutch);
  const total = engine + tire + clutch;
  // 10% bundle discount when at least two components need service
  const count = [engine, tire, clutch].filter((v) => v > 0).length;
  const bundle = count >= 2 ? Math.round((total * 0.9) / 10_000) * 10_000 : total;
  return { engine, tire, clutch, total, bundle };
}

/** Rough projected 1/4-mile-ish performance time for UI comparisons. */
export function previewStatsFromTuning(
  bike: BikeModel,
  equipped: Record<PartCategory, string>,
  tuning: TuningConfig,
  wear: WearState,
  catalog: readonly PartItem[],
): BuildStats {
  return computeBuildStats(bike, equipped, tuning, wear, catalog);
}
