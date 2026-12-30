import { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  CircleDollarSign,
  Cog,
  Flame,
  Gauge,
  HeartPulse,
  Palette,
  ShoppingCart,
  Sparkles,
  Star,
  Timer,
  Trophy,
  Weight,
  Wrench,
  Zap,
} from 'lucide-react';
import { BIKE_MAP, DEFAULT_TUNING, DEFAULT_WEAR } from '../../data/bikes';
import { PARTS, createStockEquipped } from '../../data/parts';
import { computeBuildStats } from '../../game/physics';
import { isBikeOwned, selectBikeView, useGameStore } from '../../store/useGameStore';
import type { OwnedBike } from '../../types/bike';
import { formatMoney, formatTime } from '../../utils/format';
import { BikeSelector } from './BikeSelector';
import { BikePreview } from './BikePreview';
import { PartsShop } from './PartsShop';
import { VisualCustom } from './VisualCustom';
import { MaintenanceCard } from './MaintenanceCard';
import { StatBar } from '../common/StatBar';

type GaragePanel = 'parts' | 'visual' | 'maintenance';

const PANELS: Array<{ id: GaragePanel; label: string; icon: typeof Wrench }> = [
  { id: 'parts', label: 'Phụ tùng & Nâng cấp', icon: Wrench },
  { id: 'visual', label: 'Ngoại hình', icon: Palette },
  { id: 'maintenance', label: 'Bảo dưỡng', icon: HeartPulse },
];

function previewOwnedFor(bikeId: string, ownedBikes: OwnedBike[]): OwnedBike | null {
  const owned = ownedBikes.find((b) => b.bikeId === bikeId);
  if (owned) return owned;
  return null;
}

export function GarageView() {
  const ownedBikes = useGameStore((state) => state.ownedBikes);
  const selectedBikeId = useGameStore((state) => state.selectedBikeId);
  const money = useGameStore((state) => state.money);
  const rep = useGameStore((state) => state.rep);
  const selectBike = useGameStore((state) => state.selectBike);
  const buyBike = useGameStore((state) => state.buyBike);

  const [previewBikeId, setPreviewBikeId] = useState(selectedBikeId);
  const [panel, setPanel] = useState<GaragePanel>('parts');

  // Keep the showroom in sync when the selected bike changes elsewhere.
  useEffect(() => {
    setPreviewBikeId(selectedBikeId);
  }, [selectedBikeId]);

  const view = useMemo(
    () => selectBikeView({ ownedBikes, selectedBikeId }),
    [ownedBikes, selectedBikeId],
  );

  const previewBike = BIKE_MAP[previewBikeId] ?? view?.bike ?? BIKE_MAP[BIKES_FALLBACK_ID];
  const previewOwned = previewOwnedFor(previewBike.id, ownedBikes);
  const previewIsOwned = previewOwned !== null;
  const previewIsSelected = previewBike.id === selectedBikeId;

  // Config for the showroom preview: owned → its real build; unowned → stock.
  const previewConfig = useMemo(() => {
    if (previewOwned) {
      return {
        equipped: previewOwned.equipped,
        tuning: previewOwned.tuning,
        wear: previewOwned.wear,
        visual: previewOwned.visual,
      };
    }
    return {
      equipped: createStockEquipped(),
      tuning: { ...DEFAULT_TUNING },
      wear: DEFAULT_WEAR,
      visual: previewBike.defaultVisual,
    };
  }, [previewOwned, previewBike]);

  const previewBuild = useMemo(
    () =>
      computeBuildStats(
        previewBike,
        previewConfig.equipped,
        previewConfig.tuning,
        previewConfig.wear,
        PARTS,
      ),
    [previewBike, previewConfig],
  );

  const shownOwned = view?.owned ?? null;
  const shownBike = view?.bike ?? null;
  const shownBuild = useMemo(() => {
    if (!shownBike || !shownOwned) return null;
    return computeBuildStats(shownBike, shownOwned.equipped, shownOwned.tuning, shownOwned.wear, PARTS);
  }, [shownBike, shownOwned]);

  const shownDeltas = useMemo(() => {
    if (!shownBike || !shownOwned) return null;
    const base = computeBuildStats(
      shownBike,
      shownOwned.dynoBaseline.equipped,
      shownOwned.dynoBaseline.tuning,
      shownOwned.wear,
      PARTS,
    );
    return {
      hp: shownBuild ? shownBuild.maxHp - base.maxHp : 0,
      torque: shownBuild ? shownBuild.maxTorqueNm - base.maxTorqueNm : 0,
    };
  }, [shownBike, shownOwned, shownBuild]);

  const handlePickBike = (bikeId: string) => {
    setPreviewBikeId(bikeId);
  };

  const handleSelectForGarage = (bikeId: string) => {
    if (isBikeOwned(ownedBikes, bikeId)) {
      selectBike(bikeId);
      setPreviewBikeId(bikeId);
    }
  };

  const previewLocked = !previewIsOwned && rep < previewBike.minRep;
  const previewAffordable = money >= previewBike.price;

  return (
    <div className="space-y-4">
      {/* Showroom + stats */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* Showroom */}
        <section className="panel relative overflow-hidden">
          <div className="relative h-[300px] sm:h-[360px] lg:h-[420px]">
            <BikePreview
              bike={previewBike}
              visual={previewConfig.visual}
              swingarmLengthFactor={previewBuild.swingarmLengthFactor}
            />
            {/* Top overlay */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/70 via-black/20 to-transparent p-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-2 ring-white/20"
                    style={{ backgroundColor: previewBike.colorHint }}
                  />
                  <h2 className="font-display text-2xl font-black uppercase tracking-wide text-white sm:text-3xl">
                    {previewBike.name}
                  </h2>
                  {previewIsOwned ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/30">
                      <BadgeCheck className="h-3 w-3" />
                      {previewIsSelected ? 'Đang chọn' : 'Trong gara'}
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 ring-1 ring-amber-400/30">
                      Chưa sở hữu
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs font-semibold uppercase tracking-[0.2em] text-orange-300/90">
                  {previewBike.nickname}
                </p>
                <p className="mt-1.5 max-w-md text-xs italic leading-relaxed text-zinc-400">
                  “{previewBike.tagline}”
                </p>
              </div>
              <div className="hidden shrink-0 flex-col items-end gap-1 text-right sm:flex">
                <span className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-zinc-300 backdrop-blur">
                  {previewBike.displacementCc}cc • {previewBike.cylinders === 1 ? '1 xy-lanh' : `${previewBike.cylinders} xy-lanh`} • {previewBike.gears} số
                </span>
                <span className="mono-num text-[11px] font-semibold text-zinc-400">
                  {Math.round(previewBuild.weightKg)} kg • {previewBuild.maxHp.toFixed(1)} HP
                </span>
              </div>
            </div>

            {/* Bottom overlay: highlights or purchase */}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4">
              {previewIsOwned ? (
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <ul className="flex flex-wrap gap-1.5">
                    {previewBike.highlights.map((h) => (
                      <li
                        key={h}
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/45 px-2.5 py-1 text-[11px] font-medium text-zinc-200 backdrop-blur"
                      >
                        <Sparkles className="h-3 w-3 text-orange-400" />
                        {h}
                      </li>
                    ))}
                  </ul>
                  {!previewIsSelected && (
                    <button
                      type="button"
                      onClick={() => handleSelectForGarage(previewBike.id)}
                      className="btn-primary shrink-0 px-3.5 py-2 text-xs"
                    >
                      <Cog className="h-3.5 w-3.5" />
                      Chọn xe này
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="mono-num text-xl font-black text-amber-300">
                        {formatMoney(previewBike.price)}
                      </span>
                      <span className="text-[11px] font-semibold text-zinc-400">
                        Yêu cầu {previewBike.minRep} Rep
                        {previewLocked ? ` • bạn có ${rep} Rep` : ' • đã đủ điều kiện'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {previewLocked
                        ? `Cần thêm ${previewBike.minRep - rep} Rep để mở khóa mua xe.`
                        : `Mua xe sẽ tự động chọn làm xe chính. Xe mới về ở cấu hình Zin 100%.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={previewLocked || !previewAffordable}
                    onClick={() => {
                      if (buyBike(previewBike.id)) setPreviewBikeId(previewBike.id);
                    }}
                    className={`shrink-0 ${
                      previewAffordable && !previewLocked ? 'btn-primary' : 'btn-ghost opacity-50'
                    }`}
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {previewLocked
                      ? `Khóa • ${previewBike.minRep} Rep`
                      : previewAffordable
                        ? `Mua ${previewBike.name}`
                        : 'Không đủ tiền'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Stats for previewed bike */}
        <section className="panel flex flex-col gap-4 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
              <Gauge className="h-4 w-4 text-orange-400" />
              Thông số {previewBike.name}
            </h3>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              {previewIsOwned ? 'Cấu hình hiện tại' : 'Cấu hình Zin'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
            <StatBar
              label="Công suất tối đa"
              value={`${previewBuild.maxHp.toFixed(1)} HP`}
              pct={Math.min(100, Math.pow(previewBuild.maxHp / 260, 0.62) * 100)}
              color="#f97316"
              icon={<Zap className="h-3 w-3 text-orange-400" />}
            />
            <StatBar
              label="Mô-men xoắn"
              value={`${previewBuild.maxTorqueNm.toFixed(1)} Nm`}
              pct={Math.min(100, Math.pow(previewBuild.maxTorqueNm / 190, 0.62) * 100)}
              color="#06b6d4"
              icon={<Flame className="h-3 w-3 text-cyan-400" />}
            />
            <StatBar
              label="Tốc độ tối đa (ước tính)"
              value={`${previewBuild.topSpeedEstimateKmh.toFixed(0)} km/h`}
              pct={Math.min(100, (previewBuild.topSpeedEstimateKmh / 360) * 100)}
              color="#a855f7"
              icon={<Timer className="h-3 w-3 text-violet-400" />}
            />
            <StatBar
              label="Trọng lượng"
              value={`${previewBuild.weightKg.toFixed(0)} kg`}
              pct={Math.max(8, Math.min(100, 100 - ((previewBuild.weightKg - 90) / 210) * 100))}
              color="#38bdf8"
              icon={<Weight className="h-3 w-3 text-sky-400" />}
            />
            <StatBar
              label="Độ bám đường (khô)"
              value={`${previewBuild.gripEstimatePct.toFixed(1)}%`}
              pct={(previewBuild.gripEstimatePct / 120) * 100}
              color="#22c55e"
              icon={<Cog className="h-3 w-3 text-emerald-400" />}
            />
            <StatBar
              label="Ổn định nhiệt"
              value={`${previewBuild.heatStabilityPct.toFixed(0)}%`}
              pct={previewBuild.heatStabilityPct}
              color={previewBuild.heatStabilityPct >= 70 ? '#22c55e' : previewBuild.heatStabilityPct >= 45 ? '#eab308' : '#ef4444'}
              icon={<HeartPulse className="h-3 w-3 text-emerald-400" />}
            />
          </div>

          {/* Details row */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-2 py-2">
              <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Vùng đề-pa</div>
              <div className="mono-num mt-0.5 text-[11px] font-bold text-yellow-300">
                {(previewBuild.launchMinRpm / 1000).toFixed(1)}–{(previewBuild.launchMaxRpm / 1000).toFixed(1)}k
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-2 py-2">
              <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Vùng sang số</div>
              <div className="mono-num mt-0.5 text-[11px] font-bold text-emerald-300">
                {(previewBuild.shiftMinRpm / 1000).toFixed(1)}–{(previewBuild.shiftMaxRpm / 1000).toFixed(1)}k
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-2 py-2">
              <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Redline</div>
              <div className="mono-num mt-0.5 text-[11px] font-bold text-red-400">
                {(previewBuild.redlineRpm / 1000).toFixed(1)}k RPM
              </div>
            </div>
          </div>

          {/* Build meta */}
          <div className="mt-auto grid grid-cols-2 gap-2 text-[11px]">
            <div className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
              <Zap className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
              <span className="text-zinc-400">
                NOS: <span className="font-bold text-zinc-100">{previewBuild.nitroBottles} bình</span>
              </span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
              <Cog className="h-3.5 w-3.5 shrink-0 text-orange-400" />
              <span className="text-zinc-400">
                Sang số: <span className="font-bold text-zinc-100">{Math.round(previewBuild.shiftTime * 1000)} ms</span>
              </span>
            </div>
          </div>

          {previewOwned && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[0.06] pt-3 text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1">
                <Trophy className="h-3 w-3 text-orange-400" />
                {previewOwned.wins} thắng / {previewOwned.racesEntered} trận
              </span>
              <span className="inline-flex items-center gap-1">
                <Timer className="h-3 w-3 text-cyan-400" />
                400m: {formatTime(previewOwned.best400Ms)}
              </span>
              <span>800m: {formatTime(previewOwned.best800Ms)}</span>
              <span>1200m: {formatTime(previewOwned.best1200Ms)}</span>
            </div>
          )}
        </section>
      </div>

      {/* Bike selector */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-zinc-500">Bộ sưu tập xe</h3>
          <span className="text-[11px] text-zinc-500">
            Đã sở hữu {ownedBikes.length}/{Object.keys(BIKE_MAP).length} xe
          </span>
        </div>
        <BikeSelector
          ownedBikes={ownedBikes}
          rep={rep}
          shownBikeId={previewBike.id}
          onPick={handlePickBike}
        />
      </section>

      {/* Garage workbench for selected owned bike */}
      {shownBike && shownOwned && shownBuild && (
        <section className="panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 pt-3">
            <div className="flex flex-wrap gap-1 pb-3">
              {PANELS.map((p) => {
                const Icon = p.icon;
                const active = panel === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPanel(p.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition active:scale-[0.97] sm:text-sm ${
                      active
                        ? 'border-orange-500/50 bg-orange-500/15 text-orange-200'
                        : 'border-white/[0.06] bg-white/[0.02] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-orange-400' : 'text-zinc-500'}`} />
                    {p.label}
                  </button>
                );
              })}
            </div>
            <div className="hidden items-center gap-3 pb-3 text-[11px] text-zinc-500 sm:flex">
              <span className="inline-flex items-center gap-1.5">
                <Cog className="h-3.5 w-3.5 text-orange-400" />
                Đang chỉnh: <span className="font-bold text-zinc-200">{shownBike.name}</span>
              </span>
              {panel === 'parts' && shownDeltas && (Math.abs(shownDeltas.hp) > 0.05 || Math.abs(shownDeltas.torque) > 0.05) && (
                <span className="mono-num inline-flex items-center gap-1 rounded-full border border-cyan-400/25 bg-cyan-500/10 px-2 py-0.5 font-bold text-cyan-300">
                  <CircleDollarSign className="h-3 w-3" />
                  So lần trước: {shownDeltas.hp >= 0 ? '+' : ''}
                  {shownDeltas.hp.toFixed(1)} HP
                </span>
              )}
            </div>
          </div>

          <div className="p-4">
            {panel === 'parts' && <PartsShop />}
            {panel === 'visual' && <VisualCustom bike={shownBike} owned={shownOwned} />}
            {panel === 'maintenance' && <MaintenanceCard bike={shownBike} owned={shownOwned} />}
          </div>
        </section>
      )}

      {!shownBike && (
        <div className="panel flex items-center gap-3 p-4 text-sm text-zinc-400">
          <Star className="h-4 w-4 text-orange-400" />
          Hãy chọn hoặc mua một chiếc xe để bắt đầu độ.
        </div>
      )}
    </div>
  );
}

// First bike id fallback (Wave 110) — avoids throwing if data changes unexpectedly.
const BIKES_FALLBACK_ID = 'wave110';
