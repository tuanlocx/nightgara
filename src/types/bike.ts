/** Core bike, part and build data types. */

export type PartCategory =
  | 'engine' // Lòng / Trái / Dên
  | 'exhaust' // Pô xe
  | 'ecu' // Bình xăng con / ECU / IC
  | 'clutch' // Nồi / Hộp số
  | 'tires' // Lốp xe
  | 'swingarm' // Gắp sau
  | 'cooling' // Két nước / Tản nhiệt
  | 'nitro' // Bình Nitro (NOS)
  | 'aero'; // Dàn đầu / Kính chắn gió

export interface TuningConfig {
  /** -1.0 (Đề-pa mạnh, hậu thấp) -> +1.0 (Đề-pa yếu, hậu cao) */
  gearRatioOffset: number;
  /** -1.0 (Xăng dư: máy mát, hụt ga) -> +1.0 (Xăng thiếu: bốc, nhanh nóng) */
  afrOffset: number;
  /** 18 -> 36 PSI (thấp = bám đề-pa, cao = lăn nhẹ đường dài) */
  tirePressurePsi: number;
  /** -1.0 (Trễ lửa: mát, bền) -> +1.0 (Sớm lửa: bốc dải thấp–trung, nóng & dễ knock tua cao) */
  ignitionTiming: number;
  /** -1.0 (Canh cam thiên đề-pa) -> +1.0 (Canh cam thiên hậu tốc) */
  camTimingOffset: number;
  /** -1.0 (Bắt nồi sớm: đề-pa gắt, dễ bốc đầu) -> +1.0 (Nhả côn trễ: đề-pa êm, ghìm đầu) */
  clutchEngagement: number;
}

export interface WearState {
  /** 0 -> 100 */
  engineHealth: number;
  /** 0 -> 100 */
  tireHealth: number;
  /** 0 -> 100 */
  clutchHealth: number;
}

export type RimStyle = 'spoke' | '5spoke' | 'racing';
export type ExhaustStyle = 'classic' | 'round' | 'trioval' | 'titanium';
export type DecalStyle = 'none' | 'stripe' | 'flame' | 'cyber';

export interface VisualConfig {
  bodyColor: string;
  accentColor: string;
  rimStyle: RimStyle;
  exhaustStyle: ExhaustStyle;
  decalStyle: DecalStyle;
  underglowColor: string | null;
}

export type BikeFrame =
  | 'wave'
  | 'classic'
  | 'x150'
  | 'sonic'
  | 'exciter'
  | 'winner'
  | 'satria'
  | 'raider'
  | 'cbr'
  | 'r15';

export type BikeSegment = 'Xe số' | 'Xe tay côn' | 'Mô tô' | 'Phân khối lớn';

export interface BikeModel {
  id: string;
  name: string;
  nickname: string;
  tagline: string;
  frame: BikeFrame;
  /** Showroom grouping: xe số / xe tay côn (underbone) / mô tô thể thao. */
  segment: BikeSegment;
  /** Short engine description, e.g. "DOHC 150cc". */
  engineLabel: string;
  /** Short clutch / gearbox description, e.g. "Côn tay • 6 số". */
  clutchLabel: string;
  price: number;
  minRep: number;
  /** Mechanical stats */
  displacementCc: number;
  cylinders: number;
  gears: number;
  gearRatios: number[];
  finalDrive: number;
  idleRpm: number;
  torquePeakRpm: number;
  hpPeakRpm: number;
  redlineRpm: number;
  baseTorqueNm: number;
  /** Rate at which torque falls after torquePeakRpm (0.2..0.5) */
  torqueFalloff: number;
  weightKg: number;
  wheelRadiusM: number;
  dragCd: number;
  frontalAreaM2: number;
  /** Base wheelie tendency multiplier (higher = easier to wheelie). */
  wheelieFactor: number;
  repairCostFactor: number;
  defaultVisual: VisualConfig;
  /** Short marketing bullets in the showroom. */
  highlights: string[];
  colorHint: string;
}

export interface PartEffects {
  torqueMult?: number;
  redlineAdd?: number;
  hpPeakShift?: number;
  weightAdd?: number;
  gripDryMult?: number;
  gripWetMult?: number;
  coolingAdd?: number;
  heatRateMult?: number;
  dragMult?: number;
  nitroBottles?: number;
  nitroBoost?: number;
  nitroDuration?: number;
  shiftTimeMult?: number;
  launchGripMult?: number;
  /** Multiplier on wheelie tendency (long swingarm < 1, short > 1). */
  wheelieFactorMult?: number;
  swingarmLengthFactor?: number;
  driveEfficiency?: number;
}

export interface PartItem {
  id: string;
  name: string;
  brand: string;
  category: PartCategory;
  /** 0 = stock, 1 = phổ thông, 2 = nâng cao, 3 = race spec */
  stage: 0 | 1 | 2 | 3;
  price: number;
  minRep: number;
  description: string;
  effects: PartEffects;
  /** Marker used for visual accent on cards. */
  tag: string;
}

/** Fully resolved performance of a bike + equipped parts + tuning + wear. */
export interface BuildStats {
  bikeId: string;
  bikeName: string;
  maxHp: number;
  maxTorqueNm: number;
  torquePeakRpm: number;
  hpPeakRpm: number;
  redlineRpm: number;
  idleRpm: number;
  launchMinRpm: number;
  launchMaxRpm: number;
  shiftMinRpm: number;
  shiftMaxRpm: number;
  maxGaugeRpm: number;
  /** Effective torque (Nm) at the crank, already includes parts, AFR, wear. */
  torqueAt: (rpm: number) => number;
  torqueMult: number;
  afrOffset: number;
  tirePressurePsi: number;
  ignitionTiming: number;
  camTimingOffset: number;
  clutchEngagement: number;
  afrPowerMult: number;
  afrHeatMult: number;
  /** Combined heat multiplier from ignition timing + cam timing. */
  ignitionHeatMult: number;
  /** Launch bite multiplier from clutch engagement tuning (0.88..1.12). */
  clutchBite: number;
  gearRatios: number[];
  finalDrive: number;
  gearCount: number;
  weightKg: number;
  wheelRadiusM: number;
  dragCd: number;
  frontalAreaM2: number;
  gripDry: number;
  gripWet: number;
  gripHealthFactor: number;
  coolingMult: number;
  heatRateMult: number;
  nitroBottles: number;
  nitroBoost: number;
  nitroDuration: number;
  shiftTime: number;
  launchGripMult: number;
  wheelieFactor: number;
  swingarmLengthFactor: number;
  driveEfficiency: number;
  engineHealth: number;
  tireHealth: number;
  clutchHealth: number;
  topSpeedEstimateKmh: number;
  gripEstimatePct: number;
  heatStabilityPct: number;
  /** Display helper: equipped part names. */
  partNames: Record<PartCategory, string>;
}

export interface DynoSnapshot {
  tuning: TuningConfig;
  equipped: Record<PartCategory, string>;
}

export interface OwnedBike {
  bikeId: string;
  equipped: Record<PartCategory, string>;
  tuning: TuningConfig;
  visual: VisualConfig;
  wear: WearState;
  /** Previous configuration used for dashed comparison on the Dyno chart. */
  dynoBaseline: DynoSnapshot;
  racesEntered: number;
  wins: number;
  best400Ms: number | null;
  best800Ms: number | null;
  best1200Ms: number | null;
}

export interface BuildDelta {
  hp: number;
  torque: number;
  weightKg: number;
  topSpeedKmh: number;
  gripPct: number;
  heatStability: number;
  shiftTimeMs: number;
  redlineRpm: number;
}
