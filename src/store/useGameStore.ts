import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  BikeModel,
  DecalStyle,
  DynoSnapshot,
  ExhaustStyle,
  OwnedBike,
  PartCategory,
  RimStyle,
  TuningConfig,
  VisualConfig,
  WearState,
} from '../types/bike';
import type {
  BetLevel,
  GhostFrame,
  RaceConfig,
  RaceMode,
  RaceOutcome,
  RaceStats,
  RivalSetup,
  WeatherType,
} from '../types/race';
import type {
  BountyContract,
  BountyProgress,
  FinishedRaceResult,
  GameState,
  PersonalBest,
  RaceRecord,
  RaceRewardLine,
  StartRaceParams,
  TabId,
  ToastMessage,
  Tournament,
} from '../types/game';
import { BIKES, BIKE_MAP, DEFAULT_TUNING, DEFAULT_WEAR, normalizeTuning, tuningEquals } from '../data/bikes';
import { IMPLICIT_INVENTORY, PART_CATEGORIES, PART_MAP, PARTS, createStockEquipped } from '../data/parts';
import { BET_MAP, TOURNAMENTS, getRival, getTournament } from '../data/tracks';
import { BOUNTIES } from '../data/bounties';
import { computeBuildStats, computeRepairQuote, createRivalBuild, type WearDelta } from '../game/physics';
import { clamp, roundTo } from '../utils/math';
import { formatMoney, formatSignedMoney, levelFromRep } from '../utils/format';
import {
  advanceTime,
  createInitialWorldState,
  getDynamicPartPrice,
  getWeekdayName,
  getWeeklyEvent,
  rollNextDay,
  sanitizeWorldState,
  TIME_LABEL,
} from '../systems/worldSystem';

const SAVE_KEY = 'gara-dem-save-v1';
const MAX_RECORDS = 40;

export type RepairTarget = 'engine' | 'tire' | 'clutch' | 'all';

export interface GameStore extends GameState {
  // navigation & notifications
  setActiveTab: (tab: TabId) => void;
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  removeToast: (id: number) => void;

  // garage
  selectBike: (bikeId: string) => void;
  buyBike: (bikeId: string) => boolean;
  buyPart: (partId: string) => boolean;
  equipPart: (partId: string) => boolean;
  updateTuning: (patch: Partial<TuningConfig>) => void;
  updateVisual: (patch: Partial<VisualConfig>) => void;
  repairBike: (target: RepairTarget) => boolean;

  // racing
  startRace: (params: StartRaceParams) => boolean;
  finishRace: (outcome: RaceOutcome, wearDelta: WearDelta) => void;
  retryRace: () => boolean;
  dismissRace: () => void;

  // market & world
  claimBounty: (bountyId: string) => boolean;
  grantReward: (moneyDelta: number, repDelta: number, message: string) => void;
  acquireAuctionPart: (partId: string, price: number) => boolean;
  advanceTimeOfDay: () => void;
  restOvernight: () => void;

  // settings
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  setShowHints: (show: boolean) => void;
  setScreenShake: (enabled: boolean) => void;
  exportSave: () => string;
  importSave: (json: string) => boolean;
  resetProgress: () => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

let toastSeq = 0;

function cloneTuning(tuning: TuningConfig): TuningConfig {
  return { ...tuning };
}

function cloneEquipped(equipped: Record<PartCategory, string>): Record<PartCategory, string> {
  return { ...equipped };
}

export function createOwnedBike(bike: BikeModel): OwnedBike {
  const equipped = createStockEquipped();
  const tuning = cloneTuning(DEFAULT_TUNING);
  return {
    bikeId: bike.id,
    equipped,
    tuning,
    visual: { ...bike.defaultVisual },
    wear: { ...DEFAULT_WEAR },
    dynoBaseline: { tuning: cloneTuning(tuning), equipped: cloneEquipped(equipped) },
    racesEntered: 0,
    wins: 0,
    best400Ms: null,
    best800Ms: null,
    best1200Ms: null,
  };
}

function initialGameState(): GameState {
  const starter = BIKES[0];
  return {
    money: 2_000_000,
    rep: 0,
    wins: 0,
    races: 0,
    totalEarned: 0,
    ownedBikes: [createOwnedBike(starter)],
    selectedBikeId: starter.id,
    inventory: [],
    personalBests: {},
    records: [],
    bountyProgress: {},
    titles: [],
    settings: { muted: false, volume: 0.7, showHints: true, screenShake: true },
    activeTab: 'garage',
    activeRace: null,
    lastRaceResult: null,
    toasts: [],
    lastRaceParams: null,
    counters: {
      perfectStarts: 0,
      perfectShifts: 0,
      ghostWins: 0,
      bountiesClaimed: 0,
    },
    world: createInitialWorldState(1),
  };
}

function getOwnedBike(state: Pick<GameState, 'ownedBikes' | 'selectedBikeId'>): OwnedBike | undefined {
  return state.ownedBikes.find((bike) => bike.bikeId === state.selectedBikeId) ?? state.ownedBikes[0];
}

export interface SelectedBikeView {
  owned: OwnedBike;
  bike: BikeModel;
}

export function selectBikeView(state: Pick<GameState, 'ownedBikes' | 'selectedBikeId'>): SelectedBikeView | null {
  const owned = getOwnedBike(state);
  if (!owned) return null;
  const bike = BIKE_MAP[owned.bikeId];
  if (!bike) return null;
  return { owned, bike };
}

export function hasPart(inventory: string[], partId: string): boolean {
  return IMPLICIT_INVENTORY.includes(partId) || inventory.includes(partId);
}

export function isBikeOwned(ownedBikes: OwnedBike[], bikeId: string): boolean {
  return ownedBikes.some((bike) => bike.bikeId === bikeId);
}

export function isPartEquipped(owned: OwnedBike, partId: string): boolean {
  const part = PART_MAP[partId];
  if (!part) return false;
  return owned.equipped[part.category] === partId;
}

function updateOwnedBike(
  ownedBikes: OwnedBike[],
  bikeId: string,
  updater: (bike: OwnedBike) => OwnedBike,
): OwnedBike[] {
  return ownedBikes.map((bike) => (bike.bikeId === bikeId ? updater(bike) : bike));
}

/** Apply a new equipped config while keeping the previous config as the dyno baseline. */
function withEquippedBaseline(owned: OwnedBike, nextEquipped: Record<PartCategory, string>): OwnedBike {
  return {
    ...owned,
    dynoBaseline: { tuning: cloneTuning(owned.tuning), equipped: cloneEquipped(owned.equipped) },
    equipped: nextEquipped,
  };
}

function withTuningBaseline(owned: OwnedBike, nextTuning: TuningConfig): OwnedBike {
  return {
    ...owned,
    dynoBaseline: { tuning: cloneTuning(owned.tuning), equipped: cloneEquipped(owned.equipped) },
    tuning: nextTuning,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Save sanitisation / migration
// ─────────────────────────────────────────────────────────────────────────────

const RIM_STYLES: readonly RimStyle[] = ['spoke', '5spoke', 'racing'];
const EXHAUST_STYLES: readonly ExhaustStyle[] = ['classic', 'round', 'trioval', 'titanium'];
const DECAL_STYLES: readonly DecalStyle[] = ['none', 'stripe', 'flame', 'cyber'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function pickEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function sanitizeEquipped(raw: unknown, fallback: Record<PartCategory, string>): Record<PartCategory, string> {
  const out = { ...fallback };
  if (!isRecord(raw)) return out;
  for (const category of PART_CATEGORIES) {
    const id = raw[category];
    if (typeof id === 'string') {
      const part = PART_MAP[id];
      if (part && part.category === category) out[category] = id;
    }
  }
  return out;
}

function sanitizeVisual(raw: unknown, fallback: VisualConfig): VisualConfig {
  const src = isRecord(raw) ? raw : {};
  const underglow = src.underglowColor;
  return {
    bodyColor: typeof src.bodyColor === 'string' ? src.bodyColor : fallback.bodyColor,
    accentColor: typeof src.accentColor === 'string' ? src.accentColor : fallback.accentColor,
    rimStyle: pickEnum(src.rimStyle, RIM_STYLES, fallback.rimStyle),
    exhaustStyle: pickEnum(src.exhaustStyle, EXHAUST_STYLES, fallback.exhaustStyle),
    decalStyle: pickEnum(src.decalStyle, DECAL_STYLES, fallback.decalStyle),
    underglowColor: underglow === null ? null : typeof underglow === 'string' ? underglow : fallback.underglowColor,
  };
}

function sanitizeWear(raw: unknown): WearState {
  const src = isRecord(raw) ? raw : {};
  return {
    engineHealth: clamp(finiteNumber(src.engineHealth, 100), 0, 100),
    tireHealth: clamp(finiteNumber(src.tireHealth, 100), 0, 100),
    clutchHealth: clamp(finiteNumber(src.clutchHealth, 100), 0, 100),
  };
}

function sanitizeOwnedBike(raw: unknown): OwnedBike | null {
  if (!isRecord(raw)) return null;
  const bikeId = typeof raw.bikeId === 'string' ? raw.bikeId : '';
  const bike = BIKE_MAP[bikeId];
  if (!bike) return null;

  const equipped = sanitizeEquipped(raw.equipped, createStockEquipped());
  // Saves from before the extended tuning params only carry 3 fields — fill the
  // rest with stock values so old builds keep working untouched.
  const tuning = normalizeTuning(isRecord(raw.tuning) ? (raw.tuning as Partial<TuningConfig>) : undefined);
  const rawBaseline = isRecord(raw.dynoBaseline) ? raw.dynoBaseline : {};
  const hasBaseline = isRecord(rawBaseline.equipped) || isRecord(rawBaseline.tuning);
  const dynoBaseline: DynoSnapshot = hasBaseline
    ? {
        tuning: isRecord(rawBaseline.tuning)
          ? normalizeTuning(rawBaseline.tuning as Partial<TuningConfig>)
          : cloneTuning(tuning),
        equipped: sanitizeEquipped(rawBaseline.equipped, equipped),
      }
    : { tuning: cloneTuning(tuning), equipped: cloneEquipped(equipped) };

  return {
    bikeId: bike.id,
    equipped,
    tuning,
    visual: sanitizeVisual(raw.visual, bike.defaultVisual),
    wear: sanitizeWear(raw.wear),
    dynoBaseline,
    racesEntered: Math.max(0, Math.round(finiteNumber(raw.racesEntered, 0))),
    wins: Math.max(0, Math.round(finiteNumber(raw.wins, 0))),
    best400Ms: finiteOrNull(raw.best400Ms),
    best800Ms: finiteOrNull(raw.best800Ms),
    best1200Ms: finiteOrNull(raw.best1200Ms),
  };
}

/** Validate and normalise persisted save data (both old v1 and current v2). */
function sanitizePersisted(raw: unknown): Partial<GameState> {
  const src = isRecord(raw) ? raw : {};

  const ownedBikes: OwnedBike[] = [];
  const seen = new Set<string>();
  if (Array.isArray(src.ownedBikes)) {
    for (const item of src.ownedBikes) {
      const bike = sanitizeOwnedBike(item);
      if (bike && !seen.has(bike.bikeId)) {
        seen.add(bike.bikeId);
        ownedBikes.push(bike);
      }
    }
  }
  if (ownedBikes.length === 0) {
    const starter = createOwnedBike(BIKES[0]);
    ownedBikes.push(starter);
    seen.add(starter.bikeId);
  }

  const selectedBikeId =
    typeof src.selectedBikeId === 'string' && seen.has(src.selectedBikeId)
      ? src.selectedBikeId
      : ownedBikes[0].bikeId;

  const inventory = Array.isArray(src.inventory)
    ? Array.from(
        new Set(
          src.inventory.filter((id): id is string => {
            if (typeof id !== 'string') return false;
            const part = PART_MAP[id];
            return Boolean(part) && part.stage > 0;
          }),
        ),
      )
    : [];

  const rawSettings = isRecord(src.settings) ? src.settings : {};
  const rawCounters = isRecord(src.counters) ? src.counters : {};
  const totalEarned = Math.max(0, Math.round(finiteNumber(src.totalEarned, 0)));
  const money = Math.max(0, Math.round(finiteNumber(src.money, 2_000_000)));
  const rep = Math.max(0, Math.round(finiteNumber(src.rep, 0)));

  return {
    ...(src as Partial<GameState>),
    money,
    rep,
    wins: Math.max(0, Math.round(finiteNumber(src.wins, 0))),
    races: Math.max(0, Math.round(finiteNumber(src.races, 0))),
    totalEarned,
    ownedBikes,
    selectedBikeId,
    inventory,
    personalBests: isRecord(src.personalBests) ? (src.personalBests as GameState['personalBests']) : {},
    records: Array.isArray(src.records) ? (src.records as GameState['records']) : [],
    bountyProgress: isRecord(src.bountyProgress) ? (src.bountyProgress as GameState['bountyProgress']) : {},
    titles: Array.isArray(src.titles) ? src.titles.filter((t): t is string => typeof t === 'string') : [],
    settings: {
      muted: typeof rawSettings.muted === 'boolean' ? rawSettings.muted : false,
      volume: clamp(finiteNumber(rawSettings.volume, 0.7), 0, 1),
      showHints: typeof rawSettings.showHints === 'boolean' ? rawSettings.showHints : true,
      screenShake: typeof rawSettings.screenShake === 'boolean' ? rawSettings.screenShake : true,
    },
    counters: {
      perfectStarts: Math.max(0, Math.round(finiteNumber(rawCounters.perfectStarts, 0))),
      perfectShifts: Math.max(0, Math.round(finiteNumber(rawCounters.perfectShifts, 0))),
      ghostWins: Math.max(0, Math.round(finiteNumber(rawCounters.ghostWins, 0))),
      bountiesClaimed: Math.max(0, Math.round(finiteNumber(rawCounters.bountiesClaimed, 0))),
    },
    world: sanitizeWorldState(src.world),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Bounty & title evaluation
// ─────────────────────────────────────────────────────────────────────────────

interface BountyEvalContext {
  won: boolean;
  dnf: boolean;
  mode: RaceMode;
  playerTimeMs: number | null;
  trapSpeedKmh: number;
  weather: WeatherType;
  distance: number;
  tournamentId: string;
  stats: RaceStats;
}

function evaluateBounty(bounty: BountyContract, ctx: BountyEvalContext): boolean {
  const kind = bounty.kind;
  const target = kind.target ?? 0;
  switch (kind.type) {
    case 'finishTimeUnder':
      if (ctx.playerTimeMs === null) return false;
      if (kind.distance !== undefined && kind.distance !== ctx.distance) return false;
      return ctx.playerTimeMs < target;
    case 'winRainLowWheelspin':
      // Win-type contracts only count real head-to-head races, never Ghost time-attacks.
      return (
        ctx.mode !== 'ghost' &&
        ctx.won &&
        ctx.weather === 'rain' &&
        ctx.stats.wheelspinTime < target
      );
    case 'perfectShiftStreak':
      return ctx.stats.bestPerfectStreak >= target;
    case 'winLowHeat':
      return ctx.mode !== 'ghost' && ctx.won && ctx.stats.maxHeat < target;
    case 'winWeather':
      return ctx.mode !== 'ghost' && ctx.won && ctx.weather === kind.weather;
    case 'trapSpeedOver':
      return ctx.playerTimeMs !== null && ctx.trapSpeedKmh >= target;
    case 'winTournament':
      return ctx.mode !== 'ghost' && ctx.won && ctx.tournamentId === kind.tournamentId;
    case 'wheelieStyle':
      return ctx.stats.wheelieScore >= target;
    case 'winNoDnf':
      return ctx.mode !== 'ghost' && ctx.won && !ctx.dnf;
    default:
      return false;
  }
}

function evaluateTitles(args: {
  existing: string[];
  won: boolean;
  tournament: Tournament;
  rivalId: string;
  weather: WeatherType;
  stats: RaceStats;
}): string[] {
  const unlocked: string[] = [];
  if (!args.won) return unlocked;
  const has = (title: string) => args.existing.includes(title) || unlocked.includes(title);

  if (args.tournament.id !== 'practice' && !has('Thợ Săn Cúp')) {
    unlocked.push('Thợ Săn Cúp');
  }
  if (
    args.weather === 'rain' &&
    args.stats.wheelspinTime < 1.5 &&
    args.stats.wheelieOvers === 0 &&
    !has('Bậc Thầy Đường Ướt')
  ) {
    unlocked.push('Bậc Thầy Đường Ướt');
  }
  if (
    args.tournament.titleOnWin &&
    args.rivalId === args.tournament.bossRivalId &&
    !has(args.tournament.titleOnWin)
  ) {
    unlocked.push(args.tournament.titleOnWin);
  }
  return unlocked;
}

// ─────────────────────────────────────────────────────────────────────────────
// Store
// ─────────────────────────────────────────────────────────────────────────────

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => ({
      ...initialGameState(),

      setActiveTab: (tab) => set({ activeTab: tab }),

      pushToast: (text, tone = 'info') => {
        toastSeq += 1;
        const id = toastSeq;
        set((state) => ({
          toasts: [...state.toasts.slice(-3), { id, text, tone }],
        }));
        if (typeof window !== 'undefined') {
          window.setTimeout(() => {
            const current = get().toasts;
            if (current.some((t) => t.id === id)) {
              set({ toasts: current.filter((t) => t.id !== id) });
            }
          }, 3200);
        }
      },

      removeToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),

      // ── Garage ──────────────────────────────────────────────────────────────

      selectBike: (bikeId) => {
        const state = get();
        if (!isBikeOwned(state.ownedBikes, bikeId)) return;
        set({ selectedBikeId: bikeId });
      },

      buyBike: (bikeId) => {
        const state = get();
        const bike = BIKE_MAP[bikeId];
        if (!bike) return false;
        if (isBikeOwned(state.ownedBikes, bikeId)) {
          get().pushToast('Bạn đã sở hữu xe này rồi.', 'info');
          return false;
        }
        if (bike.price > 0 && state.money < bike.price) {
          get().pushToast(`Không đủ tiền mua ${bike.name} (cần ${formatMoney(bike.price)}).`, 'error');
          return false;
        }
        if (state.rep < bike.minRep) {
          get().pushToast(`Cần ${bike.minRep} Rep để mua ${bike.name}.`, 'error');
          return false;
        }
        const owned = createOwnedBike(bike);
        set({
          money: state.money - bike.price,
          ownedBikes: [...state.ownedBikes, owned],
          selectedBikeId: bike.id,
        });
        get().pushToast(`Đã mua ${bike.name}! Xe đã được đưa về gara.`, 'success');
        return true;
      },

      buyPart: (partId) => {
        const state = get();
        const part = PART_MAP[partId];
        if (!part) return false;
        if (hasPart(state.inventory, partId)) {
          get().pushToast('Phụ tùng này đã có trong kho.', 'info');
          return false;
        }
        const livePrice = getDynamicPartPrice(part.price, part.category, state.world);
        if (state.money < livePrice) {
          get().pushToast(`Không đủ tiền mua ${part.name} (cần ${formatMoney(livePrice)}).`, 'error');
          return false;
        }
        if (state.rep < part.minRep) {
          get().pushToast(`Cần ${part.minRep} Rep để mở khóa ${part.name}.`, 'error');
          return false;
        }
        set({
          money: state.money - livePrice,
          inventory: [...state.inventory, partId],
        });
        get().pushToast(`Đã mua ${part.name} (${formatMoney(livePrice)}). Vào kho để lắp ngay!`, 'success');
        return true;
      },

      equipPart: (partId) => {
        const state = get();
        const part = PART_MAP[partId];
        if (!part) return false;
        const view = selectBikeView(state);
        if (!view) return false;
        if (!hasPart(state.inventory, partId)) {
          get().pushToast('Bạn chưa sở hữu phụ tùng này.', 'error');
          return false;
        }
        if (view.owned.equipped[part.category] === partId) return false;
        const nextEquipped = { ...view.owned.equipped, [part.category]: partId };
        set({
          ownedBikes: updateOwnedBike(state.ownedBikes, view.bike.id, (bike) =>
            withEquippedBaseline(bike, nextEquipped),
          ),
        });
        const isStock = part.stage === 0;
        get().pushToast(
          isStock ? `Đã tháo ${part.name} về zin.` : `Đã lắp ${part.name} cho ${view.bike.name}.`,
          'success',
        );
        return true;
      },

      updateTuning: (patch) => {
        const state = get();
        const view = selectBikeView(state);
        if (!view) return;
        const prev = normalizeTuning(view.owned.tuning);
        const merged: Partial<TuningConfig> = { ...prev };
        for (const key of Object.keys(patch) as Array<keyof TuningConfig>) {
          const value = patch[key];
          if (value !== undefined) merged[key] = value;
        }
        const nextTuning = normalizeTuning(merged, prev);
        if (tuningEquals(nextTuning, prev)) return;
        set({
          ownedBikes: updateOwnedBike(state.ownedBikes, view.bike.id, (bike) =>
            withTuningBaseline(bike, nextTuning),
          ),
        });
      },

      updateVisual: (patch) => {
        const state = get();
        const view = selectBikeView(state);
        if (!view) return;
        const nextVisual: VisualConfig = { ...view.owned.visual, ...patch };
        set({
          ownedBikes: updateOwnedBike(state.ownedBikes, view.bike.id, (bike) => ({
            ...bike,
            visual: nextVisual,
          })),
        });
      },

      repairBike: (target) => {
        const state = get();
        const view = selectBikeView(state);
        if (!view) return false;
        const quote = computeRepairQuote(view.bike, view.owned.wear);
        let cost = 0;
        if (target === 'all') cost = quote.bundle;
        else cost = quote[target];

        if (cost <= 0) {
          get().pushToast('Bộ phận này vẫn còn tốt, chưa cần sửa.', 'info');
          return false;
        }
        if (state.money < cost) {
          get().pushToast(`Không đủ tiền bảo dưỡng (cần ${formatMoney(cost)}).`, 'error');
          return false;
        }
        const nextWear: WearState =
          target === 'all'
            ? { engineHealth: 100, tireHealth: 100, clutchHealth: 100 }
            : { ...view.owned.wear, [`${target}Health`]: 100 };
        set({
          money: state.money - cost,
          ownedBikes: updateOwnedBike(state.ownedBikes, view.bike.id, (bike) => ({
            ...bike,
            wear: nextWear,
          })),
        });
        get().pushToast(
          target === 'all'
            ? `Đã bảo dưỡng toàn bộ ${view.bike.name} (−${formatMoney(cost)}).`
            : `Đã sửa xong bộ phận, xe đạt 100% tình trạng (−${formatMoney(cost)}).`,
          'reward',
        );
        return true;
      },

      // ── Race lifecycle ──────────────────────────────────────────────────────

      startRace: (params) => {
        const state = get();
        const push = (text: string) => get().pushToast(text, 'error');

        const tournament = getTournament(params.tournamentId);
        const view = selectBikeView(state);
        if (!view) {
          push('Chưa chọn xe.');
          return false;
        }
        if (state.activeRace) {
          push('Đang có cuộc đua diễn ra.');
          return false;
        }
        const level = levelFromRep(state.rep);
        if (state.rep < tournament.minRep) {
          push(`Cần ${tournament.minRep} Rep để vào ${tournament.name}.`);
          return false;
        }
        if (level < tournament.minLevel) {
          push(`Cần Cấp ${tournament.minLevel} để vào ${tournament.name}.`);
          return false;
        }

        const mode: RaceMode = params.mode === 'ghost' ? 'ghost' : 'race';
        const weather: WeatherType = tournament.weathers.includes(params.weather) ? params.weather : 'dry';
        const distance = tournament.distance;

        let rivalSetup: RivalSetup | null = null;
        let ghostFrames: GhostFrame[] | null = null;
        let ghostTimeMs: number | null = null;
        let ghostVisual: VisualConfig | undefined;
        let ghostBike: BikeModel | undefined;

        if (mode === 'ghost') {
          const pb: PersonalBest | undefined = state.personalBests[String(distance)];
          if (!pb || pb.ghostFrames.length === 0) {
            push(`Chưa có Ghost cho cự ly ${distance}m. Hãy hoàn thành một lượt đua sạch trước!`);
            return false;
          }
          ghostFrames = pb.ghostFrames.map((frame) => ({ ...frame }));
          ghostTimeMs = pb.timeMs;
          ghostBike = BIKE_MAP[pb.bikeId] ?? view.bike;
          ghostVisual = pb.ghostVisual ? { ...pb.ghostVisual } : { ...ghostBike.defaultVisual };
        } else {
          const rival = tournament.rivals.find((r) => r.id === params.rivalId) ?? getRival(tournament.bossRivalId);
          const rivalBike = BIKE_MAP[rival.bikeId];
          if (!rivalBike) {
            push('Không tìm thấy đối thủ.');
            return false;
          }
          const rivalBuild = createRivalBuild(rivalBike, {
            powerMult: rival.powerMult,
            weightMult: rival.weightMult,
            redlineAdd: rival.redlineAdd,
            gripMult: rival.gripMult,
            nitroBottles: rival.nitroBottles,
            nitroBoost: rival.nitroBoost,
            skill: rival.ai.skill,
          });
          const rivalVisual: VisualConfig = {
            ...rivalBike.defaultVisual,
            bodyColor: rival.color,
            accentColor: '#f8fafc',
            underglowColor: null,
          };
          rivalSetup = {
            id: rival.id,
            name: rival.name,
            nickname: rival.nickname,
            title: rival.title,
            bike: rivalBike,
            build: rivalBuild,
            visual: rivalVisual,
            ai: { ...rival.ai },
            color: rival.color,
            difficulty: rival.difficulty,
            taunt: rival.taunt,
          };
        }

        // Entry fee & betting. Practice (fee = 0) and ghost mode never take bets.
        const entryFee = mode === 'ghost' ? 0 : tournament.entryFee;
        const requestedBet: BetLevel = mode === 'ghost' || entryFee === 0 ? 'safe' : params.betLevel;
        const bet = BET_MAP[requestedBet] ?? BET_MAP.safe;
        const stake = Math.round(entryFee * bet.stakeMult);
        const rewardMult = entryFee === 0 ? 1 : bet.rewardMult;
        const totalUpfront = entryFee + stake;

        if (totalUpfront > state.money) {
          push(
            `Không đủ tiền vào kèo (cần ${formatMoney(totalUpfront)}: lệ phí ${formatMoney(entryFee)} + cọc ${formatMoney(stake)}).`,
          );
          return false;
        }

        const playerBuild = computeBuildStats(
          view.bike,
          view.owned.equipped,
          view.owned.tuning,
          view.owned.wear,
          PARTS,
        );

        const config: RaceConfig = {
          tournamentId: tournament.id,
          tournamentName: tournament.name,
          distance,
          weather,
          mode,
          betLevel: requestedBet,
          entryFee,
          stake,
          prizeBase: tournament.reward,
          rewardMult,
          repBase: tournament.repReward,
          playerName: 'Bạn',
          bike: view.bike,
          playerVisual: { ...view.owned.visual },
          playerBuild,
          rival: rivalSetup,
          ghostFrames,
          ghostTimeMs,
          ghostVisual,
          ghostBike,
        };

        const normalizedParams: StartRaceParams = {
          tournamentId: tournament.id,
          rivalId: rivalSetup ? rivalSetup.id : tournament.rivals[0]?.id ?? tournament.bossRivalId,
          weather,
          mode,
          betLevel: requestedBet,
        };

        set({
          money: state.money - totalUpfront,
          activeRace: config,
          lastRaceResult: null,
          lastRaceParams: normalizedParams,
        });
        return true;
      },

      finishRace: (outcome, wearDelta) => {
        const state = get();
        const cfg = state.activeRace;
        if (!cfg) return;
        const view = selectBikeView(state);
        if (!view) {
          set({ activeRace: null });
          return;
        }
        const tournament = getTournament(cfg.tournamentId);
        const now = Date.now();
        const stats = outcome.stats;

        // ── Money ───────────────────────────────────────────────────────────────
        // Ghost time-attacks are free and pay no cash prize (only Rep, PB and Ghost updates),
        // so they can never be farmed for infinite money.
        const prizeMoney =
          outcome.won && cfg.mode !== 'ghost' ? Math.round(cfg.prizeBase * cfg.rewardMult) : 0;
        const returnedStake = outcome.won ? cfg.stake : 0;
        const moneyDelta = returnedStake + prizeMoney - cfg.entryFee - cfg.stake;

        // ── Rep ─────────────────────────────────────────────────────────────────
        let repGained = 0;
        if (outcome.dnf) {
          repGained = 0;
        } else {
          if (cfg.mode === 'ghost') repGained += outcome.won ? 4 : 1;
          else if (outcome.won) repGained += cfg.repBase;
          if (stats.perfectStart) repGained += 2;
          repGained += Math.min(6, stats.perfectShifts);
          if (stats.bestPerfectStreak >= 3) repGained += 3;
          if (outcome.won && stats.wheelspinTime < 0.5) repGained += 2;
          if (cfg.mode !== 'ghost' && outcome.won && cfg.weather !== 'dry') repGained += 3;
        }
        const levelBefore = levelFromRep(state.rep);
        const newRep = state.rep + repGained;
        const levelAfter = levelFromRep(newRep);

        // ── Personal best & ghost storage ───────────────────────────────────────
        const distanceKey = String(cfg.distance);
        const prevPB: PersonalBest | undefined = state.personalBests[distanceKey];
        const cleanFinish =
          !outcome.dnf && outcome.playerTimeMs !== null && outcome.ghostFrames.length > 0;
        const newPB = cleanFinish && (!prevPB || (outcome.playerTimeMs as number) < prevPB.timeMs);
        const previousPBMs = prevPB ? prevPB.timeMs : null;
        const pbDeltaMs =
          outcome.playerTimeMs !== null && previousPBMs !== null
            ? outcome.playerTimeMs - previousPBMs
            : null;

        const nextPersonalBests: Record<string, PersonalBest> = { ...state.personalBests };
        if (newPB && outcome.playerTimeMs !== null) {
          nextPersonalBests[distanceKey] = {
            distance: cfg.distance,
            timeMs: outcome.playerTimeMs,
            trapSpeedKmh: outcome.trapSpeedKmh,
            ghostFrames: outcome.ghostFrames.map((frame) => ({ ...frame })),
            achievedAt: now,
            bikeName: cfg.bike.name,
            bikeId: cfg.bike.id,
            weather: cfg.weather,
            ghostVisual: { ...cfg.playerVisual },
          };
        }

        // ── Wear & bike stats ───────────────────────────────────────────────────
        const wornBike: OwnedBike = {
          ...view.owned,
          wear: {
            engineHealth: roundTo(clamp(view.owned.wear.engineHealth - wearDelta.engine, 0, 100), 1),
            tireHealth: roundTo(clamp(view.owned.wear.tireHealth - wearDelta.tire, 0, 100), 1),
            clutchHealth: roundTo(clamp(view.owned.wear.clutchHealth - wearDelta.clutch, 0, 100), 1),
          },
          racesEntered: view.owned.racesEntered + 1,
          wins: view.owned.wins + (outcome.won ? 1 : 0),
        };
        if (cleanFinish && outcome.playerTimeMs !== null) {
          const t = outcome.playerTimeMs;
          if (cfg.distance === 400) wornBike.best400Ms = wornBike.best400Ms === null ? t : Math.min(wornBike.best400Ms, t);
          else if (cfg.distance === 800) wornBike.best800Ms = wornBike.best800Ms === null ? t : Math.min(wornBike.best800Ms, t);
          else if (cfg.distance === 1200) wornBike.best1200Ms = wornBike.best1200Ms === null ? t : Math.min(wornBike.best1200Ms, t);
        }
        const nextOwnedBikes = updateOwnedBike(state.ownedBikes, view.bike.id, () => wornBike);

        // ── Bounty evaluation ───────────────────────────────────────────────────
        const bountyCtx: BountyEvalContext = {
          won: outcome.won,
          dnf: outcome.dnf,
          mode: cfg.mode,
          playerTimeMs: outcome.playerTimeMs,
          trapSpeedKmh: outcome.trapSpeedKmh,
          weather: cfg.weather,
          distance: cfg.distance,
          tournamentId: cfg.tournamentId,
          stats,
        };
        const completedBounties: BountyContract[] = [];
        const nextBountyProgress: Record<string, BountyProgress> = { ...state.bountyProgress };
        for (const bounty of BOUNTIES) {
          const existing = state.bountyProgress[bounty.id];
          if (existing?.completed) continue;
          if (evaluateBounty(bounty, bountyCtx)) {
            completedBounties.push(bounty);
            nextBountyProgress[bounty.id] = { completed: true, claimed: false, completedAt: now };
          }
        }

        // ── Titles ──────────────────────────────────────────────────────────────
        const rivalId = cfg.rival?.id ?? '';
        const unlockedTitles =
          cfg.mode === 'ghost'
            ? []
            : evaluateTitles({
                existing: state.titles,
                won: outcome.won,
                tournament,
                rivalId,
                weather: cfg.weather,
                stats,
              });
        const unlockedTitle = unlockedTitles.length > 0 ? unlockedTitles[0] : null;
        const nextTitles = unlockedTitles.length > 0 ? [...state.titles, ...unlockedTitles] : state.titles;

        // ── Record entry ────────────────────────────────────────────────────────
        const record: RaceRecord = {
          id: `${now}-${state.races + 1}`,
          date: now,
          tournamentName: cfg.tournamentName,
          distance: cfg.distance,
          mode: cfg.mode,
          won: outcome.won,
          dnf: outcome.dnf,
          playerTimeMs: outcome.playerTimeMs,
          rivalName: cfg.mode === 'ghost' ? 'GHOST' : outcome.rivalName,
          rivalTimeMs: cfg.mode === 'ghost' ? outcome.ghostTimeMs : outcome.rivalTimeMs,
          trapSpeedKmh: outcome.trapSpeedKmh,
          bikeName: cfg.bike.name,
          weather: cfg.weather,
        };

        // ── Reward breakdown lines ──────────────────────────────────────────────
        const rewardLines: RaceRewardLine[] = [];
        if (prizeMoney > 0) {
          rewardLines.push({ label: 'Tiền thưởng', value: `+${formatMoney(prizeMoney)}`, tone: 'green' });
        } else if (!outcome.won) {
          rewardLines.push({
            label: cfg.mode === 'ghost' ? 'Kết quả Ghost' : 'Tiền thưởng',
            value: '0đ',
            tone: 'zinc',
          });
        }
        if (returnedStake > 0) {
          rewardLines.push({ label: 'Hoàn tiền cọc', value: `+${formatMoney(returnedStake)}`, tone: 'green' });
        }
        if (cfg.entryFee > 0) {
          rewardLines.push({ label: 'Lệ phí vào cửa', value: `−${formatMoney(cfg.entryFee)}`, tone: 'red' });
        }
        if (cfg.stake > 0) {
          rewardLines.push({
            label: outcome.won ? 'Tiền cọc (đã hoàn)' : 'Mất tiền cọc',
            value: `${outcome.won ? '−' : '−'}${formatMoney(cfg.stake)}`,
            tone: 'red',
          });
        }
        rewardLines.push({
          label: 'Danh tiếng',
          value: repGained > 0 ? `+${repGained} Rep` : '0 Rep',
          tone: 'cyan',
        });
        rewardLines.push({
          label: 'Độ mòn (Máy / Lốp / Nồi)',
          value: `−${wearDelta.engine}% / −${wearDelta.tire}% / −${wearDelta.clutch}%`,
          tone: 'orange',
        });

        // ── Message ─────────────────────────────────────────────────────────────
        let message: string;
        if (outcome.dnf) {
          message = 'LỘT DÊN! Máy quá nhiệt trước khi về đích.';
        } else if (cfg.mode === 'ghost') {
          message = outcome.won ? 'BẠN ĐÃ VƯỢT QUA BÓNG MA CỦA CHÍNH MÌNH!' : 'Bóng ma vẫn nhanh hơn một chút — thử lại!';
        } else if (outcome.won) {
          message = outcome.rivalDnf
            ? `${outcome.rivalName ?? 'Đối thủ'} bỏ cuộc — bạn về đích an toàn!`
            : `Chiến thắng trước ${outcome.rivalName ?? 'đối thủ'}!`;
        } else {
          const gap =
            outcome.playerTimeMs !== null && outcome.rivalTimeMs !== null
              ? ` (${((outcome.rivalTimeMs - outcome.playerTimeMs) / 1000).toFixed(3)}s)`
              : '';
          message = `Thua ${outcome.rivalName ?? 'đối thủ'}${gap} — chỉnh lại xe và phục thù!`;
        }

        const result: FinishedRaceResult = {
          outcome: {
            won: outcome.won,
            dnf: outcome.dnf,
            playerTimeMs: outcome.playerTimeMs,
            rivalTimeMs: outcome.rivalTimeMs,
            rivalDnf: outcome.rivalDnf,
            rivalName: outcome.rivalName,
            ghostTimeMs: outcome.ghostTimeMs,
            ghostDeltaMs: outcome.ghostDeltaMs,
            trapSpeedKmh: outcome.trapSpeedKmh,
            stats,
          },
          bikeName: cfg.bike.name,
          tournamentName: cfg.tournamentName,
          tournamentId: cfg.tournamentId,
          distance: cfg.distance,
          weather: cfg.weather,
          mode: cfg.mode,
          betLevel: cfg.betLevel,
          moneyDelta,
          prizeMoney,
          returnedStake,
          repGained,
          rewardLines,
          wearDelta: { engine: wearDelta.engine, tire: wearDelta.tire, clutch: wearDelta.clutch },
          newPB,
          previousPBMs,
          pbDeltaMs,
          ghostDeltaMs: outcome.ghostDeltaMs,
          completedBounties,
          unlockedTitle,
          perfectShifts: stats.perfectShifts,
          levelBefore,
          levelAfter,
          message,
        };

        set({
          money: state.money + returnedStake + prizeMoney,
          totalEarned: state.totalEarned + prizeMoney,
          rep: newRep,
          wins: state.wins + (outcome.won ? 1 : 0),
          races: state.races + 1,
          ownedBikes: nextOwnedBikes,
          personalBests: nextPersonalBests,
          records: [record, ...state.records].slice(0, MAX_RECORDS),
          bountyProgress: nextBountyProgress,
          titles: nextTitles,
          counters: {
            perfectStarts: state.counters.perfectStarts + (stats.perfectStart ? 1 : 0),
            perfectShifts: state.counters.perfectShifts + stats.perfectShifts,
            ghostWins: state.counters.ghostWins + (cfg.mode === 'ghost' && outcome.won ? 1 : 0),
            bountiesClaimed: state.counters.bountiesClaimed,
          },
          activeRace: null,
          lastRaceResult: result,
        });
      },

      retryRace: () => {
        const state = get();
        const params = state.lastRaceParams;
        if (!params) return false;
        // Keep the last result visible if the retry cannot be paid for; a
        // successful startRace() call clears it again.
        set({ activeRace: null });
        return get().startRace(params);
      },

      dismissRace: () => {
        set({ activeRace: null, lastRaceResult: null });
      },

      // ── Bounties ────────────────────────────────────────────────────────────

      claimBounty: (bountyId) => {
        const state = get();
        const bounty = BOUNTIES.find((b) => b.id === bountyId);
        const progress = state.bountyProgress[bountyId];
        if (!bounty || !progress?.completed || progress.claimed) return false;
        set({
          money: state.money + bounty.rewardMoney,
          rep: state.rep + bounty.rewardRep,
          totalEarned: state.totalEarned + bounty.rewardMoney,
          bountyProgress: {
            ...state.bountyProgress,
            [bountyId]: { ...progress, claimed: true },
          },
          counters: {
            ...state.counters,
            bountiesClaimed: state.counters.bountiesClaimed + 1,
          },
        });
        get().pushToast(
          `Đã nhận thưởng “${bounty.title}”: +${formatMoney(bounty.rewardMoney)}, +${bounty.rewardRep} Rep!`,
          'reward',
        );
        return true;
      },

      // ── Market (Side jobs & auction) ────────────────────────────────────────

      grantReward: (moneyDelta, repDelta, message) => {
        const gainMoney = Math.max(0, Math.round(moneyDelta));
        const gainRep = Math.max(0, Math.round(repDelta));
        set((state) => ({
          money: state.money + gainMoney,
          rep: state.rep + gainRep,
          totalEarned: state.totalEarned + gainMoney,
        }));
        get().pushToast(message, 'reward');
      },

      acquireAuctionPart: (partId, price) => {
        const part = PART_MAP[partId];
        if (!part) return false;
        const state = get();
        if (state.inventory.includes(partId) || IMPLICIT_INVENTORY.includes(partId)) {
          get().pushToast(`Bạn đã có sẵn ${part.name} trong kho đồ!`, 'info');
          return false;
        }
        const finalPrice = Math.max(0, Math.round(price));
        if (state.money < finalPrice) {
          get().pushToast(`Không đủ tiền (${formatMoney(finalPrice)}) để nhận ${part.name}.`, 'error');
          return false;
        }
        set({
          money: state.money - finalPrice,
          inventory: [...state.inventory, partId],
        });
        const saved = part.price - finalPrice;
        const savedNote = saved > 0 ? ` (rẻ hơn shop ${formatMoney(saved)})` : '';
        get().pushToast(`Đấu giá thành công: ${part.name} — ${formatMoney(finalPrice)}${savedNote}!`, 'success');
        return true;
      },

      advanceTimeOfDay: () => {
        const { world, rolledDay } = advanceTime(get().world);
        set({ world });
        if (rolledDay) {
          const evt = getWeeklyEvent(world.day);
          get().pushToast(
            `Ngày ${world.day} (${getWeekdayName(world.day)})${evt ? ` — ${evt.title}!` : ' — Đã cập nhật tin thị trường & thời tiết.'}`,
            'info',
          );
        } else {
          get().pushToast(`Đã chuyển sang buổi ${TIME_LABEL[world.timeOfDay]}.`, 'info');
        }
      },

      restOvernight: () => {
        const world = rollNextDay(get().world);
        set({ world });
        const evt = getWeeklyEvent(world.day);
        get().pushToast(
          `Chào buổi sáng Ngày ${world.day} (${getWeekdayName(world.day)})${evt ? ` — ${evt.title}!` : ' — Giá thị trường đã cập nhật.'}`,
          'success',
        );
      },

      // ── Settings ────────────────────────────────────────────────────────────

      setMuted: (muted) => set((state) => ({ settings: { ...state.settings, muted } })),
      setVolume: (volume) =>
        set((state) => ({ settings: { ...state.settings, volume: clamp(volume, 0, 1) } })),
      setShowHints: (show) => set((state) => ({ settings: { ...state.settings, showHints: show } })),
      setScreenShake: (enabled) =>
        set((state) => ({ settings: { ...state.settings, screenShake: enabled } })),

      exportSave: () => {
        const state = get();
        const payload = {
          app: 'gara-dem-night-tuners',
          version: 2,
          exportedAt: new Date().toISOString(),
          state: {
            money: state.money,
            rep: state.rep,
            wins: state.wins,
            races: state.races,
            totalEarned: state.totalEarned,
            ownedBikes: state.ownedBikes,
            selectedBikeId: state.selectedBikeId,
            inventory: state.inventory,
            personalBests: state.personalBests,
            records: state.records,
            bountyProgress: state.bountyProgress,
            titles: state.titles,
            settings: state.settings,
          counters: state.counters,
          activeTab: state.activeTab,
          world: state.world,
        },
        };
        return JSON.stringify(payload, null, 2);
      },

      importSave: (raw) => {
        try {
          const parsed = JSON.parse(raw) as unknown;
          const candidate =
            parsed && typeof parsed === 'object' && 'state' in parsed
              ? (parsed as { state: unknown }).state
              : parsed;
          const sanitized = sanitizePersisted(candidate);
          set((state) => ({
            ...state,
            ...sanitized,
            activeRace: null,
            lastRaceResult: null,
          }));
          get().pushToast('Đã khôi phục dữ liệu lưu thành công!', 'success');
          return true;
        } catch {
          get().pushToast('File lưu không hợp lệ hoặc bị hỏng.', 'error');
          return false;
        }
      },

      resetProgress: () => {
        const fresh = initialGameState();
        set({ ...fresh });
        get().pushToast('Đã xóa toàn bộ tiến trình. Bắt đầu lại từ con số 0!', 'info');
      },
    }),
    {
      name: SAVE_KEY,
      version: 3,
      storage: createJSONStorage(() => localStorage),
      // v2 → v3: Day cycle, 3-day weather forecast, market news & dynamic pricing.
      migrate: (persistedState) => sanitizePersisted(persistedState),
      merge: (persistedState, currentState) => ({
        ...currentState,
        ...sanitizePersisted(persistedState),
      }),
      partialize: (state) => ({
        money: state.money,
        rep: state.rep,
        wins: state.wins,
        races: state.races,
        totalEarned: state.totalEarned,
        ownedBikes: state.ownedBikes,
        selectedBikeId: state.selectedBikeId,
        inventory: state.inventory,
        personalBests: state.personalBests,
        records: state.records,
        bountyProgress: state.bountyProgress,
        titles: state.titles,
        settings: state.settings,
        counters: state.counters,
        activeTab: state.activeTab,
        world: state.world,
      }),
    },
  ),
);

// ─────────────────────────────────────────────────────────────────────────────
// Convenience selectors / helpers for UI
// ─────────────────────────────────────────────────────────────────────────────

export function getTournamentById(id: string): Tournament | undefined {
  return TOURNAMENTS.find((t) => t.id === id);
}

export function netMoneyPreview(entryFee: number, reward: number, betLevel: BetLevel, ghost: boolean): {
  upfront: number;
  prizeIfWin: number;
  netIfWin: number;
  netIfLose: number;
} {
  if (ghost) {
    return { upfront: 0, prizeIfWin: 0, netIfWin: 0, netIfLose: 0 };
  }
  if (entryFee === 0) {
    return { upfront: 0, prizeIfWin: reward, netIfWin: reward, netIfLose: 0 };
  }
  const bet = BET_MAP[betLevel] ?? BET_MAP.safe;
  const stake = Math.round(entryFee * bet.stakeMult);
  const prize = Math.round(reward * bet.rewardMult);
  const upfront = entryFee + stake;
  return {
    upfront,
    prizeIfWin: prize,
    netIfWin: prize - entryFee,
    netIfLose: -upfront,
  };
}

/** Exposed for tests/debug: cumulative Rep required for a level. */
export function levelRepRequirement(level: number): number {
  return 30 * (Math.max(1, level) - 1) * Math.max(1, level);
}

export { formatSignedMoney, formatMoney };
