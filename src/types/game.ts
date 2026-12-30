import type { GhostFrame, WeatherType, BetLevel, RaceMode, AIProfile, RaceConfig } from './race';
import type { OwnedBike } from './bike';
import type { WorldState } from './world';

export interface WeatherOption {
  id: WeatherType;
  name: string;
  short: string;
  gripFactor: number;
  description: string;
  coolingBonus: number;
}

export interface Rival {
  id: string;
  name: string;
  nickname: string;
  title: string;
  bikeId: string;
  difficulty: number;
  /** Multiplier on base torque (after stock). */
  powerMult: number;
  weightMult: number;
  redlineAdd: number;
  gripMult: number;
  nitroBottles: number;
  nitroBoost: number;
  color: string;
  taunt: string;
  ai: AIProfile;
}

export interface Tournament {
  id: string;
  name: string;
  shortName: string;
  distance: number;
  tagline: string;
  description: string;
  entryFee: number;
  reward: number;
  repReward: number;
  minRep: number;
  minLevel: number;
  badgeColor: string;
  weathers: WeatherType[];
  rivals: Rival[];
  bossRivalId: string;
  titleOnWin?: string;
  tips: string[];
}

export interface BountyKind {
  type:
    | 'finishTimeUnder'
    | 'winRainLowWheelspin'
    | 'perfectShiftStreak'
    | 'winLowHeat'
    | 'winWeather'
    | 'trapSpeedOver'
    | 'winTournament'
    | 'wheelieStyle'
    | 'winNoDnf';
  target?: number;
  distance?: number;
  weather?: WeatherType;
  tournamentId?: string;
}

export interface BountyContract {
  id: string;
  title: string;
  description: string;
  hint: string;
  kind: BountyKind;
  rewardMoney: number;
  rewardRep: number;
  difficulty: 1 | 2 | 3;
}

export interface BountyProgress {
  completed: boolean;
  claimed: boolean;
  completedAt?: number;
}

export interface RaceRecord {
  id: string;
  date: number;
  tournamentName: string;
  distance: number;
  mode: RaceMode;
  won: boolean;
  dnf: boolean;
  playerTimeMs: number | null;
  rivalName: string | null;
  rivalTimeMs: number | null;
  trapSpeedKmh: number;
  bikeName: string;
  weather: WeatherType;
}

export interface PersonalBest {
  distance: number;
  timeMs: number;
  trapSpeedKmh: number;
  ghostFrames: GhostFrame[];
  achievedAt: number;
  bikeName: string;
  bikeId: string;
  weather: WeatherType;
  ghostVisual?: import('./bike').VisualConfig;
}

export interface Settings {
  muted: boolean;
  volume: number;
  showHints: boolean;
  screenShake: boolean;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error' | 'reward';
}

export interface DynoResultView {
  maxHp: number;
  maxTorque: number;
  topSpeedKmh: number;
  gripPct: number;
  heatStability: number;
  prevMaxHp: number;
  prevMaxTorque: number;
  prevTopSpeedKmh: number;
  prevGripPct: number;
  prevHeatStability: number;
}

export interface RaceRewardLine {
  label: string;
  value: string;
  tone?: 'green' | 'orange' | 'cyan' | 'red' | 'zinc';
}

export interface FinishedRaceResult {
  outcome: {
    won: boolean;
    dnf: boolean;
    playerTimeMs: number | null;
    rivalTimeMs: number | null;
    rivalDnf: boolean;
    rivalName: string | null;
    ghostTimeMs: number | null;
    ghostDeltaMs: number | null;
    trapSpeedKmh: number;
    stats: import('./race').RaceStats;
  };
  bikeName: string;
  tournamentName: string;
  tournamentId: string;
  distance: number;
  weather: WeatherType;
  mode: RaceMode;
  betLevel: BetLevel;
  moneyDelta: number;
  prizeMoney: number;
  returnedStake: number;
  repGained: number;
  rewardLines: RaceRewardLine[];
  wearDelta: { engine: number; tire: number; clutch: number };
  newPB: boolean;
  previousPBMs: number | null;
  pbDeltaMs: number | null;
  ghostDeltaMs: number | null;
  completedBounties: BountyContract[];
  unlockedTitle: string | null;
  perfectShifts: number;
  levelBefore: number;
  levelAfter: number;
  message: string;
}

export interface StartRaceParams {
  tournamentId: string;
  rivalId: string;
  weather: WeatherType;
  mode: RaceMode;
  betLevel: BetLevel;
}

export interface GameState {
  money: number;
  rep: number;
  wins: number;
  races: number;
  totalEarned: number;
  ownedBikes: OwnedBike[];
  selectedBikeId: string;
  inventory: string[];
  personalBests: Record<string, PersonalBest>;
  records: RaceRecord[];
  bountyProgress: Record<string, BountyProgress>;
  titles: string[];
  settings: Settings;
  activeTab: TabId;
  activeRace: RaceConfig | null;
  lastRaceResult: FinishedRaceResult | null;
  toasts: ToastMessage[];
  lastRaceParams: StartRaceParams | null;
  counters: {
    perfectStarts: number;
    perfectShifts: number;
    ghostWins: number;
    bountiesClaimed: number;
  };
  world: WorldState;
}

export type TabId = 'garage' | 'dyno' | 'tournaments' | 'market' | 'bounties';

export type { RaceConfig } from './race';
