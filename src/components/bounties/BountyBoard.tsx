import type { ReactNode } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardList,
  Flame,
  Ghost,
  Gift,
  History,
  Lock,
  Medal,
  Star,
  Target,
  Thermometer,
  Timer,
  Trophy,
  Wind,
  Zap,
} from 'lucide-react';
import type { BountyContract, BountyKind, PersonalBest, RaceRecord } from '../../types/game';
import type { WeatherType } from '../../types/race';
import { BOUNTIES } from '../../data/bounties';
import { TITLES } from '../../data/tracks';
import { useGameStore } from '../../store/useGameStore';
import { formatDate, formatMoney, formatTime, formatTimeDelta } from '../../utils/format';

const DIFFICULTY_LABEL: Record<1 | 2 | 3, string> = {
  1: 'Dễ',
  2: 'Khó',
  3: 'Cực khó',
};

const DIFFICULTY_STYLE: Record<1 | 2 | 3, string> = {
  1: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300',
  2: 'border-orange-400/30 bg-orange-500/10 text-orange-300',
  3: 'border-red-400/30 bg-red-500/10 text-red-300',
};

const WEATHER_LABEL: Record<WeatherType, string> = {
  dry: 'Khô',
  damp: 'Sương',
  rain: 'Mưa',
};

function bountyIcon(kind: BountyKind): ReactNode {
  switch (kind.type) {
    case 'finishTimeUnder':
      return <Timer className="h-4 w-4" />;
    case 'winRainLowWheelspin':
    case 'winWeather':
      return <Wind className="h-4 w-4" />;
    case 'perfectShiftStreak':
      return <Zap className="h-4 w-4" />;
    case 'winLowHeat':
      return <Thermometer className="h-4 w-4" />;
    case 'trapSpeedOver':
      return <Flame className="h-4 w-4" />;
    case 'winTournament':
      return <Trophy className="h-4 w-4" />;
    case 'wheelieStyle':
      return <Star className="h-4 w-4" />;
    case 'winNoDnf':
      return <CheckCircle2 className="h-4 w-4" />;
    default:
      return <Target className="h-4 w-4" />;
  }
}

const DISTANCES = [400, 800, 1200, 1600] as const;

function BountyCard({ bounty }: { bounty: BountyContract }) {
  const progress = useGameStore((state) => state.bountyProgress[bounty.id]);
  const claimBounty = useGameStore((state) => state.claimBounty);
  const completed = Boolean(progress?.completed);
  const claimed = Boolean(progress?.claimed);

  return (
    <div
      className={`relative flex flex-col rounded-2xl border p-3.5 transition ${
        claimed
          ? 'border-white/[0.06] bg-white/[0.015] opacity-70'
          : completed
            ? 'border-emerald-400/40 bg-emerald-500/[0.06] shadow-[0_0_26px_-12px_rgba(34,197,94,0.55)]'
            : 'border-white/[0.07] bg-white/[0.025]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              completed
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                : 'border-white/10 bg-white/[0.04] text-orange-300'
            }`}
          >
            {bountyIcon(bounty.kind)}
          </span>
          <div className="min-w-0">
            <h4 className="truncate text-sm font-bold text-white">{bounty.title}</h4>
            <span
              className={`mt-0.5 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${DIFFICULTY_STYLE[bounty.difficulty]}`}
            >
              {Array.from({ length: bounty.difficulty }).map((_, i) => (
                <Star key={i} className="h-2.5 w-2.5 fill-current" />
              ))}
              {DIFFICULTY_LABEL[bounty.difficulty]}
            </span>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="mono-num text-xs font-extrabold text-amber-300">+{formatMoney(bounty.rewardMoney)}</div>
          <div className="mono-num text-[10px] font-bold text-cyan-300">+{bounty.rewardRep} Rep</div>
        </div>
      </div>

      <p className="mt-2.5 text-xs leading-relaxed text-zinc-300">{bounty.description}</p>
      <p className="mt-1.5 text-[11px] leading-snug text-zinc-500">Gợi ý: {bounty.hint}</p>

      <div className="mt-auto pt-3">
        {claimed ? (
          <div className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Đã nhận thưởng
            {progress?.completedAt && (
              <span className="font-medium normal-case tracking-normal text-zinc-600">
                • {formatDate(progress.completedAt)}
              </span>
            )}
          </div>
        ) : completed ? (
          <button
            type="button"
            onClick={() => claimBounty(bounty.id)}
            className="btn-green w-full py-2 text-xs"
          >
            <Gift className="h-4 w-4" />
            Nhận thưởng • +{formatMoney(bounty.rewardMoney)}
          </button>
        ) : (
          <div className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/10 bg-white/[0.015] px-3 py-2 text-[11px] font-semibold text-zinc-500">
            <Target className="h-3.5 w-3.5" />
            Chưa hoàn thành — hãy tiếp tục đua!
          </div>
        )}
      </div>
    </div>
  );
}

function PBInfo({ pb, distance }: { pb: PersonalBest | undefined; distance: number }) {
  if (!pb) {
    return (
      <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.015] p-3.5">
        <div className="flex items-center justify-between">
          <span className="font-display text-2xl font-black text-zinc-700">{distance}m</span>
          <Timer className="h-4 w-4 text-zinc-700" />
        </div>
        <div className="mono-num mt-2 text-lg font-extrabold text-zinc-600">--.---s</div>
        <p className="mt-1 text-[11px] text-zinc-600">Chưa có kỷ lục — hoàn thành một lượt đua sạch để lập PB &amp; Ghost.</p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-cyan-400/25 bg-gradient-to-b from-cyan-500/[0.09] to-transparent p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-2xl font-black text-cyan-200">{distance}m</span>
        <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-300">
          <Ghost className="h-3 w-3" />
          Ghost sẵn sàng
        </span>
      </div>
      <div className="mono-num mt-1.5 text-2xl font-black leading-none text-white">{formatTime(pb.timeMs)}</div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-zinc-500">
        <span>
          Tốc độ bẫy: <span className="mono-num font-bold text-zinc-300">{pb.trapSpeedKmh.toFixed(1)} km/h</span>
        </span>
        <span>
          Xe: <span className="font-bold text-zinc-300">{pb.bikeName}</span>
        </span>
        <span>
          Thời tiết: <span className="font-bold text-zinc-300">{WEATHER_LABEL[pb.weather]}</span>
        </span>
        <span>
          Lập lúc: <span className="font-bold text-zinc-300">{formatDate(pb.achievedAt)}</span>
        </span>
      </div>
    </div>
  );
}

function RecordRow({ record }: { record: RaceRecord }) {
  const isGhost = record.mode === 'ghost';
  const good = record.won && !record.dnf;
  return (
    <tr className="border-t border-white/[0.05] text-xs">
      <td className="whitespace-nowrap px-2.5 py-2 text-[11px] text-zinc-500">{formatDate(record.date)}</td>
      <td className="px-2.5 py-2">
        <div className="font-bold text-zinc-200">{record.tournamentName}</div>
        <div className="text-[10px] text-zinc-500">
          {record.distance}m • {WEATHER_LABEL[record.weather]} • {record.bikeName}
        </div>
      </td>
      <td className="px-2.5 py-2">
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
            isGhost
              ? 'border-cyan-400/30 bg-cyan-500/10 text-cyan-300'
              : 'border-orange-400/30 bg-orange-500/10 text-orange-300'
          }`}
        >
          {isGhost ? <Ghost className="h-2.5 w-2.5" /> : <Flame className="h-2.5 w-2.5" />}
          {isGhost ? 'Ghost' : 'Đối kháng'}
        </span>
      </td>
      <td className="px-2.5 py-2">
        <span
          className={`inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${
            record.dnf
              ? 'bg-red-500/15 text-red-300'
              : good
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-zinc-500/15 text-zinc-300'
          }`}
        >
          {record.dnf ? 'DNF' : good ? 'Thắng' : 'Thua'}
        </span>
      </td>
      <td className="mono-num whitespace-nowrap px-2.5 py-2 text-right font-bold text-zinc-100">
        {record.dnf ? '—' : formatTime(record.playerTimeMs)}
      </td>
      <td className="mono-num whitespace-nowrap px-2.5 py-2 text-right text-zinc-400">
        {record.dnf || record.rivalTimeMs === null
          ? '—'
          : `${formatTime(record.rivalTimeMs)}${
              record.playerTimeMs !== null
                ? ` (${formatTimeDelta(record.playerTimeMs - record.rivalTimeMs)})`
                : ''
            }`}
      </td>
      <td className="mono-num whitespace-nowrap px-2.5 py-2 text-right font-semibold text-cyan-200/90">
        {record.dnf ? '—' : `${record.trapSpeedKmh.toFixed(0)} km/h`}
      </td>
    </tr>
  );
}

export function BountyBoard() {
  const bountyProgress = useGameStore((state) => state.bountyProgress);
  const personalBests = useGameStore((state) => state.personalBests);
  const records = useGameStore((state) => state.records);
  const titles = useGameStore((state) => state.titles);
  const counters = useGameStore((state) => state.counters);

  const completedCount = BOUNTIES.filter((b) => bountyProgress[b.id]?.completed).length;
  const claimedCount = BOUNTIES.filter((b) => bountyProgress[b.id]?.claimed).length;
  const claimable = BOUNTIES.filter((b) => {
    const p = bountyProgress[b.id];
    return p?.completed && !p.claimed;
  });
  const claimableMoney = claimable.reduce((sum, b) => sum + b.rewardMoney, 0);

  // Order: claimable → in progress → already claimed.
  const ordered = [
    ...BOUNTIES.filter((b) => {
      const p = bountyProgress[b.id];
      return p?.completed && !p.claimed;
    }),
    ...BOUNTIES.filter((b) => !bountyProgress[b.id]?.completed),
    ...BOUNTIES.filter((b) => bountyProgress[b.id]?.claimed),
  ];

  return (
    <div className="space-y-4">
      {/* Summary */}
      <section className="panel relative overflow-hidden p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-black uppercase tracking-wide text-white sm:text-2xl">
                Bảng Nhiệm Vụ <span className="text-orange-500 text-glow-orange">Đường Đêm</span>
              </h2>
              <span className="chip border-orange-400/25 text-orange-200">
                <ClipboardList className="h-3 w-3" />
                {completedCount}/{BOUNTIES.length} hoàn thành
              </span>
            </div>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-zinc-400">
              Hoàn thành các kèo thử thách trong lúc đua để mở khóa phần thưởng. Khi điều kiện được thỏa mãn, kèo sẽ
              sáng lên — bấm “Nhận thưởng” để cộng tiền và Rep vào tài khoản.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.07] px-3 py-2">
              <div className="text-[9px] font-bold uppercase tracking-wider text-emerald-300/70">Chờ nhận thưởng</div>
              <div className="mono-num text-sm font-black text-emerald-200">
                {claimable.length} kèo • {formatMoney(claimableMoney)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Đã nhận</div>
              <div className="mono-num text-sm font-black text-zinc-200">
                {claimedCount}/{BOUNTIES.length}
              </div>
            </div>
          </div>
        </div>

        {/* Career counters */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
            <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Perfect Start</div>
            <div className="mono-num mt-0.5 text-base font-black text-emerald-300">{counters.perfectStarts}</div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
            <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Tổng Perfect Shift</div>
            <div className="mono-num mt-0.5 text-base font-black text-cyan-300">{counters.perfectShifts}</div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
            <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Thắng Ghost</div>
            <div className="mono-num mt-0.5 text-base font-black text-cyan-200">{counters.ghostWins}</div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2">
            <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Kèo đã nhận thưởng</div>
            <div className="mono-num mt-0.5 text-base font-black text-amber-300">{counters.bountiesClaimed}</div>
          </div>
        </div>
      </section>

      {/* Bounties */}
      <section>
        <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-zinc-500">
          <Target className="h-3.5 w-3.5 text-orange-400" />
          Kèo thử thách ({BOUNTIES.length})
        </h3>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {ordered.map((bounty) => (
            <BountyCard key={bounty.id} bounty={bounty} />
          ))}
        </div>
      </section>

      {/* Personal bests */}
      <section className="panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
            <Medal className="h-4 w-4 text-cyan-400" />
            Kỷ lục cá nhân &amp; Ghost
          </h3>
          <span className="text-[11px] text-zinc-500">
            Ghost được ghi lại ở 20Hz và dùng cho chế độ Đua Bóng Ma
          </span>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {DISTANCES.map((distance) => (
            <PBInfo key={distance} pb={personalBests[String(distance)]} distance={distance} />
          ))}
        </div>
      </section>

      {/* Titles */}
      <section className="panel p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
          <Award className="h-4 w-4 text-amber-400" />
          Bộ sưu tập danh hiệu
        </h3>
        <div className="grid gap-2 sm:grid-cols-3">
          {Object.entries(TITLES).map(([title, description]) => {
            const owned = titles.includes(title);
            return (
              <div
                key={title}
                className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 ${
                  owned
                    ? 'border-amber-400/35 bg-amber-500/[0.07]'
                    : 'border-white/[0.06] bg-white/[0.015]'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                    owned ? 'bg-amber-500/15 text-amber-300' : 'bg-white/[0.04] text-zinc-600'
                  }`}
                >
                  {owned ? <Award className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0">
                  <div className={`text-xs font-bold ${owned ? 'text-amber-200' : 'text-zinc-500'}`}>{title}</div>
                  <div className="mt-0.5 text-[10px] leading-snug text-zinc-500">{description}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Records */}
      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
          <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
            <History className="h-4 w-4 text-violet-400" />
            Lịch sử thi đấu
          </h3>
          <span className="text-[11px] text-zinc-500">{records.length} trận gần nhất</span>
        </div>
        {records.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <Trophy className="h-8 w-8 text-zinc-700" />
            <p className="text-sm font-semibold text-zinc-400">Chưa có trận đấu nào</p>
            <p className="max-w-sm text-xs text-zinc-500">
              Vào tab Giải Đấu để bắt đầu hành trình chinh phục đường đêm. Mỗi trận đấu sẽ được ghi lại tại đây.
            </p>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                  <th className="px-2.5 py-2 font-bold">Thời gian</th>
                  <th className="px-2.5 py-2 font-bold">Giải đấu / Xe</th>
                  <th className="px-2.5 py-2 font-bold">Chế độ</th>
                  <th className="px-2.5 py-2 font-bold">Kết quả</th>
                  <th className="px-2.5 py-2 text-right font-bold">Thời gian</th>
                  <th className="px-2.5 py-2 text-right font-bold">Đối thủ / Ghost</th>
                  <th className="px-2.5 py-2 text-right font-bold">Tốc độ bẫy</th>
                </tr>
              </thead>
              <tbody>
                {records.slice(0, 12).map((record) => (
                  <RecordRow key={record.id} record={record} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
