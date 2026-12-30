import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Ghost,
  Gift,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Thermometer,
  Timer,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import type { FinishedRaceResult, RaceRewardLine } from '../../types/game';
import type { WeatherType } from '../../types/race';
import { useGameStore } from '../../store/useGameStore';
import { formatMoney, formatSignedMoney, formatTime, formatTimeDelta } from '../../utils/format';
import { formatSigned } from '../../utils/format';

interface RaceResultModalProps {
  result: FinishedRaceResult;
}

const TONE_TEXT: Record<NonNullable<RaceRewardLine['tone']>, string> = {
  green: 'text-emerald-300',
  orange: 'text-orange-300',
  cyan: 'text-cyan-300',
  red: 'text-red-300',
  zinc: 'text-zinc-400',
};

const WEATHER_LABEL: Record<WeatherType, string> = {
  dry: 'Đường khô',
  damp: 'Đêm ẩm sương',
  rain: 'Mưa phùn',
};

function StatTile({
  icon,
  label,
  value,
  tone = 'text-zinc-100',
}: {
  icon: ReactNode;
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2">
      <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider text-zinc-500">
        {icon}
        {label}
      </div>
      <div className={`mono-num mt-1 truncate text-sm font-extrabold ${tone}`}>{value}</div>
    </div>
  );
}

export function RaceResultModal({ result }: RaceResultModalProps) {
  const retryRace = useGameStore((state) => state.retryRace);
  const dismissRace = useGameStore((state) => state.dismissRace);
  const [retrying, setRetrying] = useState(false);

  const outcome = result.outcome;
  const stats = outcome.stats;
  const isGhost = result.mode === 'ghost';
  const isDnf = outcome.dnf;
  const won = outcome.won;

  // Allow Escape to dismiss the modal.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismissRace();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dismissRace]);

  const handleRetry = () => {
    setRetrying(true);
    window.setTimeout(() => {
      retryRace();
      setRetrying(false);
    }, 60);
  };

  const headline = isDnf ? 'LỘT DÊN!' : isGhost ? (won ? 'VƯỢT GHOST!' : 'GHOST THẮNG!') : won ? 'CHIẾN THẮNG!' : 'THUA CUỘC';
  const headlineColor = isDnf
    ? 'text-red-400 text-glow-red'
    : won
      ? 'text-emerald-400 text-glow-green'
      : 'text-orange-400 text-glow-orange';
  const headlineBorder = isDnf
    ? 'border-red-500/40 bg-red-500/[0.08]'
    : won
      ? 'border-emerald-500/40 bg-emerald-500/[0.08]'
      : 'border-orange-500/40 bg-orange-500/[0.08]';

  const rivalLabel = isGhost ? 'Ghost' : (outcome.rivalName ?? 'Đối thủ');
  const rivalTime = isGhost ? outcome.ghostTimeMs : outcome.rivalTimeMs;
  const timeDelta =
    outcome.playerTimeMs !== null && rivalTime !== null ? outcome.playerTimeMs - rivalTime : null;

  const startQualityLabel =
    stats.startQuality === 'perfect' ? 'Perfect Start' : stats.startQuality === 'good' ? 'Good Start' : 'Bad Start';
  const startQualityTone =
    stats.startQuality === 'perfect'
      ? 'text-emerald-300'
      : stats.startQuality === 'good'
        ? 'text-cyan-300'
        : 'text-orange-300';

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-5">
      <div className="my-auto w-full max-w-2xl animate-popIn overflow-hidden rounded-2xl border border-white/10 bg-night-900 shadow-[0_40px_120px_-20px_rgba(0,0,0,0.95)]">
        {/* Header */}
        <div className={`relative border-b px-4 py-4 sm:px-6 ${headlineBorder}`}>
          <button
            type="button"
            onClick={dismissRace}
            className="absolute right-3 top-3 rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Đóng kết quả"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-start gap-3 pr-8">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border sm:h-14 sm:w-14 ${
                isDnf
                  ? 'border-red-400/40 bg-red-500/15 text-red-300'
                  : won
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-orange-400/40 bg-orange-500/15 text-orange-300'
              }`}
            >
              {isDnf ? (
                <AlertTriangle className="h-7 w-7" />
              ) : won ? (
                <Trophy className="h-7 w-7" />
              ) : (
                <Flame className="h-7 w-7" />
              )}
            </div>
            <div className="min-w-0">
              <div className={`font-display text-3xl font-black uppercase leading-none tracking-wide sm:text-4xl ${headlineColor}`}>
                {headline}
              </div>
              <p className="mt-1.5 text-xs font-medium leading-relaxed text-zinc-300 sm:text-sm">{result.message}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="chip border-white/10 text-zinc-200">
                  {result.tournamentName} • {result.distance}m
                </span>
                <span className="chip border-cyan-400/25 text-cyan-200">
                  <Wind className="h-3 w-3" />
                  {WEATHER_LABEL[result.weather]}
                </span>
                <span className="chip border-white/10 text-zinc-300">
                  {isGhost ? <Ghost className="h-3 w-3" /> : <Target className="h-3 w-3" />}
                  {isGhost ? 'Đua Bóng Ma' : 'Đối kháng'}
                </span>
                <span className="chip border-white/10 text-zinc-400">{result.bikeName}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="max-h-[calc(100dvh-180px)] space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {/* New PB banner */}
          {result.newPB && (
            <div className="flex items-center gap-3 rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/15 to-orange-500/10 px-3.5 py-2.5">
              <Sparkles className="h-5 w-5 shrink-0 text-amber-300" />
              <div className="min-w-0">
                <div className="text-sm font-extrabold uppercase tracking-wide text-amber-200">
                  Kỷ lục cá nhân mới • {result.distance}m!
                </div>
                <div className="text-[11px] text-amber-100/70">
                  {outcome.playerTimeMs !== null ? formatTime(outcome.playerTimeMs) : '--'} •{' '}
                  {outcome.trapSpeedKmh.toFixed(0)} km/h
                  {result.previousPBMs !== null && result.pbDeltaMs !== null && (
                    <>
                      {' '}
                      • nhanh hơn {formatTime(Math.abs(result.pbDeltaMs))} so với PB cũ ({formatTime(result.previousPBMs)})
                    </>
                  )}
                  {' '}• Ghost mới đã được lưu!
                </div>
              </div>
            </div>
          )}

          {/* Times */}
          <div className="grid gap-2.5 sm:grid-cols-3">
            <div className="rounded-xl border border-orange-400/25 bg-orange-500/[0.06] px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-orange-300/80">
                <Timer className="h-3 w-3" />
                Thời gian của bạn
              </div>
              <div className="mono-num mt-1 text-2xl font-black leading-none text-white">
                {isDnf ? 'DNF' : formatTime(outcome.playerTimeMs)}
              </div>
              <div className="mt-1 text-[10px] text-zinc-500">
                Tốc độ bẫy: <span className="mono-num font-bold text-zinc-300">{outcome.trapSpeedKmh.toFixed(1)} km/h</span>
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                {isGhost ? <Ghost className="h-3 w-3" /> : <Flame className="h-3 w-3" />}
                {rivalLabel}
              </div>
              <div className="mono-num mt-1 text-2xl font-black leading-none text-zinc-200">
                {isGhost
                  ? rivalTime !== null
                    ? formatTime(rivalTime)
                    : 'Chưa có'
                  : outcome.rivalDnf
                    ? 'DNF'
                    : formatTime(rivalTime)}
              </div>
              <div className="mt-1 text-[10px] text-zinc-500">
                {isGhost ? 'Bản ghi Ghost cũ của bạn' : outcome.rivalDnf ? 'Đối thủ bỏ cuộc vì quá nhiệt' : 'Thời gian về đích'}
              </div>
            </div>
            <div
              className={`rounded-xl border px-3.5 py-3 ${
                timeDelta === null || isDnf
                  ? 'border-white/[0.07] bg-white/[0.025]'
                  : timeDelta < 0
                    ? 'border-emerald-400/25 bg-emerald-500/[0.06]'
                    : 'border-red-400/25 bg-red-500/[0.06]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                {timeDelta !== null && timeDelta < 0 ? (
                  <TrendingUp className="h-3 w-3 text-emerald-400" />
                ) : (
                  <TrendingDown className="h-3 w-3 text-red-400" />
                )}
                Cách biệt
              </div>
              <div
                className={`mono-num mt-1 text-2xl font-black leading-none ${
                  timeDelta === null || isDnf
                    ? 'text-zinc-500'
                    : timeDelta < 0
                      ? 'text-emerald-300'
                      : 'text-red-300'
                }`}
              >
                {isDnf ? '—' : timeDelta === null ? '—' : formatTimeDelta(timeDelta)}
              </div>
              <div className="mt-1 text-[10px] text-zinc-500">
                {isDnf
                  ? 'Không có thời gian về đích'
                  : timeDelta === null
                    ? 'Không có đối thủ'
                    : timeDelta < 0
                      ? 'Bạn nhanh hơn'
                      : timeDelta === 0
                        ? 'Bằng nhau'
                        : 'Bạn chậm hơn'}
              </div>
            </div>
          </div>

          {/* Rewards */}
          <div className="rounded-xl border border-white/[0.07] bg-night-950/50 p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-zinc-300">
                <Trophy className="h-3.5 w-3.5 text-amber-400" />
                Phần thưởng &amp; chi phí
              </h3>
              <span
                className={`mono-num text-sm font-black ${
                  result.moneyDelta >= 0 ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {formatSignedMoney(result.moneyDelta)}
              </span>
            </div>
            <div className="space-y-1">
              {result.rewardLines.map((line) => (
                <div key={line.label} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-zinc-400">{line.label}</span>
                  <span className={`mono-num font-bold ${TONE_TEXT[line.tone ?? 'zinc']}`}>{line.value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Bounties & titles */}
          {(result.completedBounties.length > 0 || result.unlockedTitle || result.levelAfter > result.levelBefore) && (
            <div className="space-y-2">
              {result.levelAfter > result.levelBefore && (
                <div className="flex items-center gap-3 rounded-xl border border-cyan-400/35 bg-cyan-500/[0.08] px-3.5 py-2.5">
                  <Star className="h-5 w-5 shrink-0 text-cyan-300" />
                  <div className="text-xs font-bold text-cyan-100">
                    LÊN CẤP {result.levelAfter}!{' '}
                    <span className="font-medium text-cyan-200/70">
                      (từ cấp {result.levelBefore}) — mở khóa thêm giải đấu và nâng cấp mới.
                    </span>
                  </div>
                </div>
              )}
              {result.unlockedTitle && (
                <div className="flex items-center gap-3 rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/15 to-yellow-500/[0.06] px-3.5 py-2.5">
                  <Award className="h-5 w-5 shrink-0 text-amber-300" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                      Danh hiệu mới: “{result.unlockedTitle}”
                    </div>
                    <div className="text-[11px] text-amber-100/60">Đã được thêm vào bộ sưu tập danh hiệu của bạn.</div>
                  </div>
                </div>
              )}
              {result.completedBounties.map((bounty) => (
                <div
                  key={bounty.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-emerald-400/30 bg-emerald-500/[0.07] px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Gift className="h-4 w-4 shrink-0 text-emerald-300" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-emerald-100">Hoàn thành: {bounty.title}</div>
                      <div className="text-[10px] text-emerald-200/60">Vào tab Nhiệm Vụ để nhận thưởng</div>
                    </div>
                  </div>
                  <div className="mono-num shrink-0 text-right text-[11px] font-bold text-emerald-300">
                    +{formatMoney(bounty.rewardMoney)}
                    <div className="text-cyan-300">+{bounty.rewardRep} Rep</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Telemetry */}
          <div>
            <h3 className="mb-2 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-zinc-300">
              <Zap className="h-3.5 w-3.5 text-orange-400" />
              Thông số trận đấu
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <StatTile
                icon={<Sparkles className="h-3 w-3 text-emerald-400" />}
                label="Đề-pa"
                value={startQualityLabel}
                tone={startQualityTone}
              />
              <StatTile
                icon={<CheckCircle2 className="h-3 w-3 text-cyan-400" />}
                label="Perfect Shift"
                value={`${stats.perfectShifts} / ${stats.shifts}`}
                tone="text-cyan-200"
              />
              <StatTile
                icon={<Flame className="h-3 w-3 text-orange-400" />}
                label="Chuỗi hoàn hảo nhất"
                value={`${stats.bestPerfectStreak} lần`}
              />
              <StatTile
                icon={<Timer className="h-3 w-3 text-zinc-400" />}
                label="Tốc độ tối đa"
                value={`${stats.maxSpeedKmh.toFixed(0)} km/h`}
              />
              <StatTile
                icon={<Thermometer className="h-3 w-4 text-red-400" />}
                label="Nhiệt độ cao nhất"
                value={`${stats.maxHeat.toFixed(0)}°C`}
                tone={stats.maxHeat >= 85 ? 'text-red-300' : 'text-zinc-100'}
              />
              <StatTile
                icon={<Wind className="h-3 w-3 text-yellow-400" />}
                label="Trượt bánh"
                value={`${stats.wheelspinTime.toFixed(2)}s`}
                tone={stats.wheelspinTime < 0.5 ? 'text-emerald-300' : 'text-yellow-300'}
              />
              <StatTile
                icon={<Star className="h-3 w-3 text-violet-400" />}
                label="Điểm bốc đầu"
                value={formatSigned(stats.wheelieScore, 0)}
                tone={stats.wheelieScore > 0 ? 'text-violet-300' : 'text-zinc-400'}
              />
              <StatTile
                icon={<Clock className="h-3 w-3 text-blue-400" />}
                label="Thời gian NOS"
                value={`${stats.nosTime.toFixed(1)}s`}
                tone="text-blue-200"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col-reverse gap-2 border-t border-white/[0.07] bg-night-950/60 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-[11px] leading-snug text-zinc-500">
            {result.mode === 'ghost'
              ? 'Ghost mới sẽ được lưu nếu bạn phá kỷ lục.'
              : 'Đua lại sẽ trừ lại lệ phí và tiền cọc (nếu có).'}
          </p>
          <div className="flex items-center gap-2">
            <button type="button" onClick={dismissRace} className="btn-ghost flex-1 sm:flex-none">
              Đóng
            </button>
            <button
              type="button"
              onClick={handleRetry}
              disabled={retrying}
              className="btn-primary flex-1 sm:flex-none"
            >
              <RotateCcw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
              Đua lại
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
