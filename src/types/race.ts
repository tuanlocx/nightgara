import type { BikeModel, BuildStats, VisualConfig } from './bike';

export type WeatherType = 'dry' | 'damp' | 'rain';

export type RacePhase = 'countdown' | 'racing' | 'finished';
export type RaceMode = 'race' | 'ghost';
export type BetLevel = 'safe' | 'x1.5' | 'x2.5';

export interface GhostFrame {
  /** Thời gian (ms) */
  t: number;
  /** Quãng đường (m) */
  distance: number;
  /** Tốc độ (m/s) */
  speed: number;
  /** Góc bốc đầu (độ) */
  wheelie: number;
}

export interface AIProfile {
  /** 0..1 — higher reacts faster and shifts closer to the green zone. */
  skill: number;
  /** Reaction delay in seconds when the green light turns on. */
  reaction: number;
  /** 0..1 — how much the AI tends to shift late (0 = earliest green, 1 = redline). */
  shiftBias: number;
  /** Late shift jitter in rpm. */
  shiftJitterRpm: number;
  usesTuck: boolean;
  usesNitro: boolean;
  /** Target launch RPM as a fraction of torque peak (0.65..0.95). */
  launchTargetFactor: number;
  /** Preferred wheelie angle the AI tries to hold before lifting. */
  wheelieSafeAngle: number;
}

export interface RacerSnapshot {
  id: string;
  name: string;
  isPlayer: boolean;
  isGhost: boolean;
  distance: number;
  progress: number;
  speedMs: number;
  speedKmh: number;
  rpm: number;
  gearIndex: number;
  gearLabel: string;
  heat: number;
  wheelieAngle: number;
  wheelspin: boolean;
  wheelspinAmount: number;
  tucking: boolean;
  nitroActive: boolean;
  nitroBottlesLeft: number;
  nitroRemaining: number;
  nitroDuration: number;
  finished: boolean;
  finishTimeMs: number | null;
  dnf: boolean;
  wheelieOverTimer: number;
  gapToPlayerM: number;
}

export type RaceEventType =
  | 'perfectStart'
  | 'goodStart'
  | 'badStart'
  | 'perfectShift'
  | 'goodShift'
  | 'earlyShift'
  | 'overRev'
  | 'wheelspin'
  | 'wheelie'
  | 'wheelieOver'
  | 'nitro'
  | 'overheat'
  | 'dnf'
  | 'finish'
  | 'count'
  | 'go';

export interface RaceEvent {
  id: number;
  type: RaceEventType;
  text: string;
  subtext?: string;
  timeMs: number;
}

export interface RaceSnapshot {
  phase: RacePhase;
  raceTimeMs: number;
  countdown: number;
  countdownLabel: string;
  lightsOn: number;
  greenLight: boolean;
  raceDistance: number;
  weather: WeatherType;
  mode: RaceMode;
  player: RacerSnapshot;
  rival: RacerSnapshot | null;
  ghost: RacerSnapshot | null;
  ghostTimeMs: number | null;
  events: RaceEvent[];
  lastEvent: RaceEvent | null;
  lastEventAgeMs: number;
  liveBanner: { text: string; tone: 'green' | 'orange' | 'red' | 'cyan'; timeMs: number } | null;
  isTucking: boolean;
  feedback: ShiftFeedback | null;
  /** Frame rate hint for renderer, not shown to user. */
  fps: number;
}

export interface ShiftFeedback {
  kind: 'perfect' | 'good' | 'early' | 'overrev';
  text: string;
}

export interface WeatherInfo {
  id: WeatherType;
  name: string;
  short: string;
  gripFactor: number;
  description: string;
  visibility: number;
  coolingBonus: number;
}

export interface RivalSetup {
  id: string;
  name: string;
  nickname: string;
  title: string;
  bike: BikeModel;
  build: BuildStats;
  visual: VisualConfig;
  ai: AIProfile;
  color: string;
  difficulty: number;
  taunt: string;
}

export interface RaceConfig {
  tournamentId: string;
  tournamentName: string;
  distance: number;
  weather: WeatherType;
  mode: RaceMode;
  betLevel: BetLevel;
  entryFee: number;
  stake: number;
  prizeBase: number;
  rewardMult: number;
  repBase: number;
  playerName: string;
  bike: BikeModel;
  playerVisual: VisualConfig;
  playerBuild: BuildStats;
  rival: RivalSetup | null;
  ghostFrames: GhostFrame[] | null;
  ghostTimeMs: number | null;
  ghostVisual?: VisualConfig;
  ghostBike?: BikeModel;
}

export interface RaceStats {
  maxSpeedKmh: number;
  maxHeat: number;
  heatOver85Time: number;
  wheelspinTime: number;
  perfectShifts: number;
  bestPerfectStreak: number;
  perfectStart: boolean;
  startQuality: 'perfect' | 'good' | 'bad';
  wheelieScore: number;
  maxWheelieAngle: number;
  wheelieOvers: number;
  nosTime: number;
  shifts: number;
  overRevTime: number;
}

export interface RaceOutcome {
  won: boolean;
  dnf: boolean;
  playerTimeMs: number | null;
  rivalTimeMs: number | null;
  rivalDnf: boolean;
  rivalName: string | null;
  ghostTimeMs: number | null;
  ghostDeltaMs: number | null;
  trapSpeedKmh: number;
  stats: RaceStats;
  ghostFrames: GhostFrame[];
}
