import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Ban,
  Cloud,
  CloudRain,
  Coins,
  Droplets,
  Flag,
  Flame,
  Gauge,
  Ghost,
  Lock,
  Play,
  ShieldCheck,
  Skull,
  Star,
  Sun,
  Swords,
  Timer,
  Trophy,
  Wind,
  Zap,
} from 'lucide-react';
import type { BetLevel, RaceMode, WeatherType } from '../../types/race';
import { BET_OPTIONS, TOURNAMENTS, WEATHERS } from '../../data/tracks';
import { BIKES } from '../../data/bikes';
import { selectBikeView, useGameStore } from '../../store/useGameStore';
import type { Rival, Tournament } from '../../types/game';
import { formatMoney, formatTime, levelFromRep } from '../../utils/format';

const WEATHER_ICON: Record<WeatherType, typeof Sun> = {
  dry: Sun,
  damp: Cloud,
  rain: CloudRain,
};

function DifficultyStars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" title={`Độ khó ${value}/5`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`h-3 w-3 ${i < value ? 'fill-amber-400 text-amber-400' : 'text-zinc-700'}`}
        />
      ))}
    </span>
  );
}

export function RaceLobby() {
  const money = useGameStore((state) => state.money);
  const rep = useGameStore((state) => state.rep);
  const ownedBikes = useGameStore((state) => state.ownedBikes);
  const selectedBikeId = useGameStore((state) => state.selectedBikeId);
  const personalBests = useGameStore((state) => state.personalBests);
  const startRace = useGameStore((state) => state.startRace);
  const setActiveTab = useGameStore((state) => state.setActiveTab);

  const level = levelFromRep(rep);
  const view = useMemo(
    () => selectBikeView({ ownedBikes, selectedBikeId }),
    [ownedBikes, selectedBikeId],
  );

  const firstPlayable = useMemo(() => {
    const reversed = [...TOURNAMENTS].reverse();
    const found = reversed.find((t) => rep >= t.minRep && level >= t.minLevel);
    return found?.id ?? TOURNAMENTS[0].id;
  }, [rep, level]);

  const [tournamentId, setTournamentId] = useState<string>(firstPlayable);
  const [rivalByTournament, setRivalByTournament] = useState<Record<string, string>>({});
  const [weather, setWeather] = useState<WeatherType>('dry');
  const [mode, setMode] = useState<RaceMode>('race');
  const [betLevel, setBetLevel] = useState<BetLevel>('safe');

  const tournament = useMemo<Tournament>(
    () => TOURNAMENTS.find((t) => t.id === tournamentId) ?? TOURNAMENTS[0],
    [tournamentId],
  );

  // Reset weather/ghost mode/bet when switching tournament.
  useEffect(() => {
    setWeather(tournament.weathers.includes('dry') ? 'dry' : tournament.weathers[0] ?? 'dry');
    setBetLevel('safe');
  }, [tournament.id, tournament.weathers]);

  const rivalId = useMemo(() => {
    const saved = rivalByTournament[tournament.id];
    if (saved && tournament.rivals.some((r) => r.id === saved)) return saved;
    return tournament.rivals[0]?.id ?? tournament.bossRivalId;
  }, [rivalByTournament, tournament]);

  const rival = useMemo<Rival | undefined>(
    () => tournament.rivals.find((r) => r.id === rivalId) ?? tournament.rivals[0],
    [tournament, rivalId],
  );

  const pb = personalBests[String(tournament.distance)];
  const tournamentUnlocked = rep >= tournament.minRep && level >= tournament.minLevel;
  const ghostAvailable = Boolean(pb && pb.ghostFrames.length > 0);
  const effectiveMode: RaceMode = mode === 'ghost' && ghostAvailable ? 'ghost' : 'race';
  const isGhostRun = effectiveMode === 'ghost';
  const entryFee = isGhostRun ? 0 : tournament.entryFee;
  const betDisabled = isGhostRun || entryFee === 0;
  const effectiveBet: BetLevel = betDisabled ? 'safe' : betLevel;

  const bet = BET_OPTIONS.find((b) => b.id === effectiveBet) ?? BET_OPTIONS[0];
  const stake = betDisabled ? 0 : Math.round(entryFee * bet.stakeMult);
  const upfront = entryFee + stake;
  // Ghost time-attacks are free and pay no cash prize — only Rep, PB and Ghost updates.
  const prizeIfWin = isGhostRun
    ? 0
    : Math.round(tournament.reward * (betDisabled ? 1 : bet.rewardMult));
  const netIfWin = isGhostRun ? 0 : prizeIfWin - entryFee;
  const netIfLose = isGhostRun ? 0 : -upfront;

  const notEnoughMoney = upfront > money;
  const ghostMissing = mode === 'ghost' && !ghostAvailable;
  const canStart =
    tournamentUnlocked && !notEnoughMoney && !ghostMissing && (effectiveMode === 'ghost' || Boolean(rival));

  const handleStart = () => {
    if (!canStart) return;
    startRace({
      tournamentId: tournament.id,
      rivalId: rival?.id ?? tournament.bossRivalId,
      weather,
      mode: effectiveMode,
      betLevel: effectiveBet,
    });
  };

  const WeatherIcon = WEATHER_ICON[weather];

  return (
    <div className="space-y-4">
      {/* Tournament picker */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-zinc-500">
            <Flag className="h-3.5 w-3.5 text-orange-400" />
            Chọn giải đấu
          </h2>
          <span className="text-[11px] text-zinc-500">
            Cấp {level} • {rep} Rep • {formatMoney(money)}
          </span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {TOURNAMENTS.map((t) => {
            const unlocked = rep >= t.minRep && level >= t.minLevel;
            const active = t.id === tournament.id;
            const ownPB = personalBests[String(t.distance)];
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTournamentId(t.id)}
                className={`group relative overflow-hidden rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98] ${
                  active
                    ? 'border-orange-500/60 bg-gradient-to-b from-orange-500/[0.15] to-white/[0.02] shadow-[0_0_26px_-10px_rgba(249,115,22,0.7)]'
                    : 'border-white/[0.07] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
                }`}
              >
                <div
                  className="absolute inset-x-0 top-0 h-0.5"
                  style={{ backgroundColor: t.badgeColor }}
                />
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-night-950"
                    style={{ backgroundColor: t.badgeColor }}
                  >
                    {t.distance}m
                  </span>
                  {unlocked ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                      <BadgeCheck className="h-3 w-3" />
                      Đã mở
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-400">
                      <Lock className="h-3 w-3" />
                      {t.minRep} Rep • Cấp {t.minLevel}
                    </span>
                  )}
                </div>
                <div className={`mt-2 text-sm font-extrabold ${active ? 'text-white' : 'text-zinc-100'}`}>
                  {t.name}
                </div>
                <div className="mt-0.5 text-[11px] text-zinc-500">{t.tagline}</div>
                <div className="mt-2.5 flex items-center justify-between text-[11px]">
                  <span className="mono-num font-bold text-amber-300">{formatMoney(t.reward)}</span>
                  {ownPB ? (
                    <span className="mono-num inline-flex items-center gap-1 text-cyan-300/90">
                      <Timer className="h-3 w-3" />
                      {formatTime(ownPB.timeMs)}
                    </span>
                  ) : (
                    <span className="text-zinc-600">Chưa có PB</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {/* Left column: tournament details, rivals, weather */}
        <div className="space-y-4">
          {/* Tournament header */}
          <section className="panel p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-2xl font-black uppercase tracking-wide text-white">
                    {tournament.name}
                  </h3>
                  <span className="chip border-white/10">
                    <Flag className="h-3 w-3 text-orange-400" />
                    {tournament.distance}m
                  </span>
                  {tournament.titleOnWin && (
                    <span className="chip border-amber-400/30 text-amber-300">
                      <Trophy className="h-3 w-3" />
                      Danh hiệu: {tournament.titleOnWin}
                    </span>
                  )}
                </div>
                <p className="mt-2 max-w-2xl text-xs leading-relaxed text-zinc-400">{tournament.description}</p>
              </div>
              <div className="grid shrink-0 grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Lệ phí</div>
                  <div className="mono-num mt-0.5 text-xs font-extrabold text-zinc-100">
                    {tournament.entryFee === 0 ? 'Miễn phí' : formatMoney(tournament.entryFee)}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] px-3 py-2">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Thưởng</div>
                  <div className="mono-num mt-0.5 text-xs font-extrabold text-amber-300">
                    {formatMoney(tournament.reward)}
                  </div>
                </div>
                <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.06] px-3 py-2">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Rep</div>
                  <div className="mono-num mt-0.5 text-xs font-extrabold text-cyan-300">+{tournament.repReward}</div>
                </div>
              </div>
            </div>
            <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {tournament.tips.map((tip) => (
                <li key={tip} className="flex items-start gap-2 text-[11px] leading-relaxed text-zinc-400">
                  <Zap className="mt-0.5 h-3 w-3 shrink-0 text-yellow-400" />
                  {tip}
                </li>
              ))}
            </ul>
          </section>

          {/* Rivals */}
          <section className="panel p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
                <Swords className="h-4 w-4 text-orange-400" />
                Chọn đối thủ
              </h3>
              <span className="text-[11px] text-zinc-500">
                {effectiveMode === 'ghost' ? 'Chế độ Bóng Ma: không có đối thủ AI' : `${tournament.rivals.length} tay đua`}
              </span>
            </div>
            <div className={`grid gap-2.5 md:grid-cols-2 ${effectiveMode === 'ghost' ? 'pointer-events-none opacity-45' : ''}`}>
              {tournament.rivals.map((r) => {
                const isBoss = r.id === tournament.bossRivalId;
                const active = r.id === rivalId;
                const rivalBike = BIKES.find((b) => b.id === r.bikeId);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRivalByTournament((prev) => ({ ...prev, [tournament.id]: r.id }))}
                    className={`relative flex gap-3 rounded-xl border p-3 text-left transition-all active:scale-[0.99] ${
                      active
                        ? isBoss
                          ? 'border-red-500/60 bg-red-500/[0.09] shadow-[0_0_24px_-10px_rgba(239,68,68,0.7)]'
                          : 'border-orange-500/55 bg-orange-500/[0.08] shadow-[0_0_24px_-10px_rgba(249,115,22,0.7)]'
                        : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]'
                    }`}
                  >
                    {/* color bar */}
                    <span
                      className="mt-0.5 h-auto w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: r.color, boxShadow: `0 0 10px ${r.color}99` }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-white">{r.name}</span>
                        {isBoss && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-red-300 ring-1 ring-red-400/30">
                            <Skull className="h-2.5 w-2.5" />
                            Trùm
                          </span>
                        )}
                        {active && (
                          <span className="ml-auto inline-flex items-center rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                            Đã chọn
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-orange-300/80">
                        {r.nickname} • {r.title}
                      </div>
                      <p className="mt-1.5 text-[11px] italic leading-snug text-zinc-400">{r.taunt}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-semibold text-zinc-500">
                        <span className="inline-flex items-center gap-1">
                          <Gauge className="h-3 w-3 text-zinc-400" />
                          {rivalBike?.name ?? r.bikeId}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Flame className="h-3 w-3 text-orange-400" />
                          Động cơ ×{r.powerMult.toFixed(2)}
                        </span>
                        {r.nitroBottles > 0 && (
                          <span className="inline-flex items-center gap-1 text-cyan-400">
                            <Zap className="h-3 w-3" />
                            NOS ×{r.nitroBottles}
                          </span>
                        )}
                        <DifficultyStars value={r.difficulty} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            {effectiveMode === 'ghost' && (
              <p className="mt-3 flex items-start gap-2 rounded-lg border border-cyan-400/20 bg-cyan-500/[0.06] px-3 py-2 text-[11px] leading-relaxed text-cyan-200/90">
                <Ghost className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Chế độ Bóng Ma: bạn đua với bản ghi tốt nhất của chính mình trên cự ly {tournament.distance}m. Không
                mất lệ phí, không có đối thủ AI, không áp dụng đặt cược và không có thưởng tiền — chỉ tính Rep, kỷ lục
                cá nhân và Ghost mới. Các kèo thắng trận đấu không được tính trong chế độ này.
              </p>
            )}
          </section>

          {/* Weather */}
          <section className="panel p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
              <WeatherIcon className="h-4 w-4 text-cyan-400" />
              Thời tiết đường đua
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {WEATHERS.filter((w) => tournament.weathers.includes(w.id)).map((w) => {
                const Icon = WEATHER_ICON[w.id];
                const active = weather === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWeather(w.id)}
                    className={`rounded-xl border p-3 text-left transition-all active:scale-[0.98] ${
                      active
                        ? 'border-cyan-400/60 bg-cyan-500/[0.1] shadow-[0_0_22px_-10px_rgba(6,182,212,0.7)]'
                        : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-bold text-zinc-100">
                        <Icon className={`h-4 w-4 ${active ? 'text-cyan-300' : 'text-zinc-400'}`} />
                        {w.name}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${
                          active ? 'bg-cyan-400 text-night-950' : 'bg-white/[0.06] text-zinc-400'
                        }`}
                      >
                        {Math.round(w.gripFactor * 100)}% bám
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">{w.description}</p>
                    <div className="mt-2 flex items-center gap-3 text-[10px] font-semibold text-zinc-500">
                      <span className="inline-flex items-center gap-1">
                        <Droplets className="h-3 w-3 text-cyan-400" />
                        Làm mát +{Math.round(w.coolingBonus * 100)}%
                      </span>
                      {w.id === 'rain' && (
                        <span className="inline-flex items-center gap-1 text-amber-400/90">
                          <AlertTriangle className="h-3 w-3" />
                          Cần lốp mưa
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right column: race setup & start */}
        <div className="space-y-4">
          {/* Current bike */}
          <section className="panel p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
                <Wind className="h-4 w-4 text-orange-400" />
                Xe ra trận
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('garage')}
                className="text-[11px] font-semibold text-orange-400 transition hover:text-orange-300"
              >
                Đổi xe / độ thêm →
              </button>
            </div>
            {view ? (
              <div className="flex items-center gap-3">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10"
                  style={{
                    background: `linear-gradient(135deg, ${view.owned.visual.bodyColor}33, ${view.owned.visual.accentColor}22)`,
                  }}
                >
                  <Gauge className="h-5 w-5" style={{ color: view.owned.visual.bodyColor }} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-white">{view.bike.name}</div>
                  <div className="truncate text-[11px] text-zinc-500">
                    {view.bike.displacementCc}cc • {view.bike.gears} số • {view.owned.visual.exhaustStyle} • màu{' '}
                    <span style={{ color: view.owned.visual.bodyColor }}>{view.owned.visual.bodyColor}</span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Tình trạng</div>
                  <div className="mono-num text-xs font-bold text-emerald-300">
                    {Math.round((view.owned.wear.engineHealth + view.owned.wear.tireHealth + view.owned.wear.clutchHealth) / 3)}%
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-zinc-500">Chưa có xe.</div>
            )}
            {(view?.owned.wear.engineHealth ?? 100) < 50 ||
            (view?.owned.wear.tireHealth ?? 100) < 50 ||
            (view?.owned.wear.clutchHealth ?? 100) < 50 ? (
              <p className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-400/20 bg-amber-500/[0.06] px-2.5 py-2 text-[11px] leading-snug text-amber-200/90">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Xe đang xuống cấp khá nặng. Hãy bảo dưỡng trong tab Gara trước khi đua!
              </p>
            ) : null}
          </section>

          {/* Mode, bet & start */}
          <section className="panel space-y-4 p-4">
            <div>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">Chế độ đua</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('race')}
                  className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.98] ${
                    mode === 'race'
                      ? 'border-orange-500/55 bg-orange-500/[0.12] text-orange-100'
                      : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/20'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold">
                    <Swords className="h-3.5 w-3.5" />
                    Đối kháng AI
                  </span>
                  <span className="text-[10px] leading-snug text-zinc-500">Đua trực tiếp với đối thủ đã chọn</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('ghost')}
                  className={`relative flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.98] ${
                    mode === 'ghost'
                      ? 'border-cyan-400/55 bg-cyan-500/[0.12] text-cyan-100'
                      : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/20'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold">
                    <Ghost className="h-3.5 w-3.5" />
                    Đua Bóng Ma (Ghost)
                  </span>
                  <span className="text-[10px] leading-snug text-zinc-500">
                    {ghostAvailable ? `PB ${formatTime(pb?.timeMs)} • miễn lệ phí` : 'Chưa có Ghost cho cự ly này'}
                  </span>
                </button>
              </div>
              {ghostMissing && (
                <p className="mt-2 flex items-start gap-2 rounded-lg border border-amber-400/25 bg-amber-500/[0.07] px-2.5 py-2 text-[11px] leading-snug text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Bạn cần hoàn thành một lượt đua sạch cự ly {tournament.distance}m (không DNF) để tạo Ghost trước
                  khi bật chế độ này.
                </p>
              )}
              {mode === 'ghost' && ghostAvailable && pb && (
                <div className="mt-2 rounded-lg border border-cyan-400/20 bg-cyan-500/[0.05] px-3 py-2 text-[11px] text-cyan-100/90">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">Ghost {tournament.distance}m của bạn</span>
                    <span className="mono-num font-black text-cyan-300">{formatTime(pb.timeMs)}</span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-cyan-200/60">
                    {pb.bikeName} • {pb.trapSpeedKmh.toFixed(0)} km/h • thời tiết {pb.weather}
                  </div>
                </div>
              )}
            </div>

            {/* Bet options */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">Mức cược</h3>
                {betDisabled && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-500">
                    <Ban className="h-3 w-3" />
                    {effectiveMode === 'ghost' ? 'Ghost không đặt cược' : 'Sân tập miễn phí — không cược'}
                  </span>
                )}
              </div>
              <div className="space-y-1.5">
                {BET_OPTIONS.map((opt) => {
                  const active = effectiveBet === opt.id;
                  const disabled = betDisabled;
                  const optStake = Math.round(entryFee * opt.stakeMult);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => setBetLevel(opt.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 ${
                        active && !disabled
                          ? 'border-orange-400/60 bg-orange-500/[0.1]'
                          : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-xs font-bold text-zinc-100">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: opt.color }}
                          />
                          {opt.label}
                        </span>
                        <span className="mt-0.5 block text-[10px] leading-snug text-zinc-500">{opt.description}</span>
                      </span>
                      <span className="mono-num shrink-0 text-right text-[11px] font-bold text-zinc-300">
                        {opt.id === 'safe' ? '0đ cọc' : `Cọc ${formatMoney(optStake)}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cost summary */}
            <div className="space-y-1.5 rounded-xl border border-white/[0.07] bg-night-950/60 p-3 text-xs">
              <div className="flex items-center justify-between text-zinc-400">
                <span>Lệ phí vào cửa</span>
                <span className="mono-num font-semibold text-zinc-200">
                  {entryFee === 0 ? 'Miễn phí' : formatMoney(entryFee)}
                </span>
              </div>
              <div className="flex items-center justify-between text-zinc-400">
                <span>Tiền cọc ({bet.label})</span>
                <span className="mono-num font-semibold text-zinc-200">{formatMoney(stake)}</span>
              </div>
              <div className="my-1 border-t border-dashed border-white/10" />
              <div className="flex items-center justify-between">
                <span className="font-bold text-zinc-200">Trả trước</span>
                <span className={`mono-num text-sm font-black ${notEnoughMoney ? 'text-red-400' : 'text-white'}`}>
                  {formatMoney(upfront)}
                </span>
              </div>
              {isGhostRun ? (
                <>
                  <div className="flex items-center justify-between text-cyan-300/90">
                    <span>Thưởng tiền (chế độ Ghost)</span>
                    <span className="text-right text-[11px] font-bold">Không — chỉ tính Rep, PB &amp; Ghost</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>Rủi ro tiền bạc</span>
                    <span className="mono-num font-bold text-emerald-400">0đ</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between text-emerald-300/90">
                    <span>Thắng nhận (thưởng + hoàn cọc)</span>
                    <span className="mono-num font-bold">
                      +{formatMoney(prizeIfWin + stake)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>Lãi ròng nếu thắng</span>
                    <span className={`mono-num font-bold ${netIfWin >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {netIfWin >= 0 ? '+' : '−'}
                      {formatMoney(Math.abs(netIfWin))}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>Nếu thua / bỏ cuộc</span>
                    <span className="mono-num font-bold text-red-400/90">
                      {netIfLose === 0 ? '0đ' : `−${formatMoney(Math.abs(netIfLose))}`}
                    </span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between text-[11px] text-zinc-500">
                <span>Số dư sau khi trả trước</span>
                <span className={`mono-num font-bold ${money - upfront < 0 ? 'text-red-400' : 'text-zinc-300'}`}>
                  {formatMoney(Math.max(0, money - upfront))}
                </span>
              </div>
            </div>

            {/* Warnings */}
            {!tournamentUnlocked && (
              <p className="flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-500/[0.08] px-2.5 py-2 text-[11px] leading-snug text-red-200">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Cần {tournament.minRep} Rep và Cấp {tournament.minLevel} để vào giải này (bạn đang có {rep} Rep, Cấp{' '}
                {level}).
              </p>
            )}
            {tournamentUnlocked && notEnoughMoney && (
              <p className="flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-500/[0.08] px-2.5 py-2 text-[11px] leading-snug text-red-200">
                <Coins className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Không đủ tiền trả trước (cần {formatMoney(upfront)}, bạn có {formatMoney(money)}). Hãy chọn mức cược
                thấp hơn hoặc kiếm thêm tiền.
              </p>
            )}

            <button
              type="button"
              onClick={handleStart}
              disabled={!canStart}
              className={`w-full py-3.5 text-base ${
                canStart
                  ? effectiveMode === 'ghost'
                    ? 'btn-cyan'
                    : 'btn-primary'
                  : 'btn-ghost cursor-not-allowed opacity-40'
              }`}
            >
              {effectiveMode === 'ghost' ? (
                <>
                  <Ghost className="h-5 w-5" />
                  Đua Bóng Ma {tournament.distance}m
                </>
              ) : (
                <>
                  <Play className="h-5 w-5" />
                  Xuất phát • {tournament.distance}m
                </>
              )}
            </button>
            <p className="text-center text-[10px] text-zinc-600">
              Phím: giữ <kbd className="rounded bg-white/10 px-1 text-zinc-300">Space</kbd> ga •{' '}
              <kbd className="rounded bg-white/10 px-1 text-zinc-300">W</kbd> sang số • giữ{' '}
              <kbd className="rounded bg-white/10 px-1 text-zinc-300">Shift</kbd> núp gió •{' '}
              <kbd className="rounded bg-white/10 px-1 text-zinc-300">N</kbd> NOS
            </p>
          </section>

          {WeatherIcon === Sun ? null : (
            <div className="panel flex items-center gap-2.5 px-4 py-3 text-[11px] text-zinc-400">
              <ShieldCheck className="h-4 w-4 shrink-0 text-cyan-400" />
              Mẹo thời tiết: trời ẩm/mưa giảm độ bám nhưng giúp máy mát hơn. Cân nhắc lốp và AFR trước khi xuất phát.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
