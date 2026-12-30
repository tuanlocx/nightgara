import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Clock,
  Coins,
  Flame,
  Gavel,
  RefreshCw,
  ShoppingBag,
  Timer,
  Wrench,
  Zap,
} from 'lucide-react';
import { CATEGORY_META, PARTS, STAGE_COLOR, STAGE_LABEL } from '../../data/parts';
import type { PartItem } from '../../types/bike';
import { hasPart, useGameStore } from '../../store/useGameStore';
import { formatMoney } from '../../utils/format';

const JOB_COOLDOWNS_KEY = 'gara-dem-job-cooldowns-v1';

function loadJobCooldowns(): Record<string, number> {
  try {
    const raw = localStorage.getItem(JOB_COOLDOWNS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveJobCooldowns(cooldowns: Record<string, number>): void {
  try {
    localStorage.setItem(JOB_COOLDOWNS_KEY, JSON.stringify(cooldowns));
  } catch {
    // ignore storage errors
  }
}

function formatCooldown(remainSec: number): string {
  const m = Math.floor(remainSec / 60);
  const s = remainSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface SideJob {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  minMoney: number;
  maxMoney: number;
  rep: number;
  cooldownSec: number;
  accent: string;
  icon: typeof Briefcase;
}

const SIDE_JOBS: SideJob[] = [
  {
    id: 'ship',
    title: 'Ship Hàng Đêm',
    subtitle: 'Nhanh gọn • Hồi 5 phút',
    description: 'Chạy giao phụ tùng xuyên đêm cho các tiệm độ trong phố.',
    minMoney: 350_000,
    maxMoney: 650_000,
    rep: 3,
    cooldownSec: 5 * 60,
    accent: '#22c55e',
    icon: Zap,
  },
  {
    id: 'repair',
    title: 'Sửa & Canh Nồi Khách',
    subtitle: 'Thợ gara • Hồi 12 phút',
    description: 'Rã máy, thay bố nồi, canh xăng gió cho anh em chơi xe.',
    minMoney: 900_000,
    maxMoney: 1_600_000,
    rep: 8,
    cooldownSec: 12 * 60,
    accent: '#06b6d4',
    icon: Wrench,
  },
  {
    id: 'custom',
    title: 'Độ Xe Thuê Cho Dân Chơi',
    subtitle: 'Kèo lớn • Hồi 25 phút',
    description: 'Nhận trọn gói lên trái, map ECU, test Dyno giao xe VIP.',
    minMoney: 2_200_000,
    maxMoney: 3_800_000,
    rep: 18,
    cooldownSec: 25 * 60,
    accent: '#f97316',
    icon: Briefcase,
  },
];

const AI_BIDDERS = [
  'Minh Khói',
  'Hùng Bốn Máy',
  'Tuấn Độ',
  'Vy Tốc Độ',
  'Khải Mãnh Thú',
  'Bóng Đêm',
  'Sơn Phố',
  'Hoàng Titan',
];

interface AuctionLot {
  id: string;
  part: PartItem;
  currentBid: number;
  bidStep: number;
  buyoutPrice: number;
  leader: string | null; // null = no bid, 'player' = player, otherwise AI name
  endsAt: number; // timestamp ms
  maxPrice: number; // AI stops bidding past this
  sold: boolean;
  wonByPlayer: boolean;
}

function roundTo10k(n: number): number {
  return Math.max(50_000, Math.round(n / 10_000) * 10_000);
}

function createAuctionLots(inventory: string[], count = 4): AuctionLot[] {
  const candidates = PARTS.filter((p) => p.stage >= 1 && p.price > 0);
  const unowned = candidates.filter((p) => !hasPart(inventory, p.id));
  const pool = unowned.length >= count ? unowned : candidates;
  const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, count);
  const now = Date.now();

  return shuffled.map((part, idx) => {
    const startRatio = 0.45 + Math.random() * 0.16; // 45% - 61% retail
    const buyoutRatio = 0.8 + Math.random() * 0.12; // 80% - 92% retail
    const currentBid = roundTo10k(part.price * startRatio);
    const bidStep = roundTo10k(Math.max(50_000, part.price * 0.06));
    const buyoutPrice = roundTo10k(part.price * buyoutRatio);
    const maxPrice = roundTo10k(part.price * (0.68 + Math.random() * 0.22));
    const durationSec = 42 + idx * 10;

    return {
      id: `${part.id}-${now}-${idx}`,
      part,
      currentBid,
      bidStep,
      buyoutPrice,
      leader: null,
      endsAt: now + durationSec * 1000,
      maxPrice,
      sold: false,
      wonByPlayer: false,
    };
  });
}

export function MarketView() {
  const money = useGameStore((state) => state.money);
  const inventory = useGameStore((state) => state.inventory);
  const grantReward = useGameStore((state) => state.grantReward);
  const acquireAuctionPart = useGameStore((state) => state.acquireAuctionPart);
  const pushToast = useGameStore((state) => state.pushToast);

  const [now, setNow] = useState(() => Date.now());
  const [cooldowns, setCooldowns] = useState<Record<string, number>>(() => loadJobCooldowns());

  const [lots, setLots] = useState<AuctionLot[]>(() => createAuctionLots(inventory, 4));

  const refreshLots = useCallback(() => {
    setLots(createAuctionLots(useGameStore.getState().inventory, 4));
    pushToast('Đã làm mới phiên đấu giá phụ tùng đêm!', 'info');
  }, [pushToast]);

  // 1-second heartbeat for job cooldowns, auction countdown & AI bidding
  useEffect(() => {
    const timer = window.setInterval(() => {
      const t = Date.now();
      setNow(t);

      setLots((prev) => {
        let changed = false;
        const next = prev.map((lot) => {
          if (lot.sold) return lot;

          // Lot ended → settle
          if (t >= lot.endsAt) {
            changed = true;
            if (lot.leader === 'player') {
              const ok = acquireAuctionPart(lot.part.id, lot.currentBid);
              return { ...lot, sold: true, wonByPlayer: ok };
            }
            return { ...lot, sold: true, wonByPlayer: false };
          }

          // AI occasional counter-bid
          const remainingSec = (lot.endsAt - t) / 1000;
          const canAiBid =
            lot.currentBid + lot.bidStep < lot.buyoutPrice &&
            lot.currentBid + lot.bidStep <= lot.maxPrice &&
            remainingSec > 2;

          if (canAiBid && Math.random() < (lot.leader === 'player' ? 0.14 : 0.06)) {
            changed = true;
            const aiName = AI_BIDDERS[Math.floor(Math.random() * AI_BIDDERS.length)];
            if (lot.leader === 'player') {
              pushToast(`${aiName} vừa trả giá cao hơn cho ${lot.part.name}!`, 'info');
            }
            return {
              ...lot,
              currentBid: lot.currentBid + lot.bidStep,
              leader: aiName,
              // Extend slightly on snipe bids
              endsAt: remainingSec < 7 ? lot.endsAt + 5000 : lot.endsAt,
            };
          }

          return lot;
        });
        return changed ? next : prev;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [acquireAuctionPart, pushToast]);

  const handleDoJob = (job: SideJob) => {
    const readyAt = cooldowns[job.id] ?? 0;
    if (now < readyAt) return;
    const reward = roundTo10k(job.minMoney + Math.random() * (job.maxMoney - job.minMoney));
    const nextCooldowns = { ...cooldowns, [job.id]: now + job.cooldownSec * 1000 };
    setCooldowns(nextCooldowns);
    saveJobCooldowns(nextCooldowns);
    grantReward(reward, job.rep, `${job.title}: nhận +${formatMoney(reward)} & +${job.rep} Rep!`);
  };

  const handleBid = (lotId: string) => {
    setLots((prev) =>
      prev.map((lot) => {
        if (lot.id !== lotId || lot.sold) return lot;
        const alreadyOwned = hasPart(inventory, lot.part.id);
        if (alreadyOwned) {
          pushToast(`Bạn đã có ${lot.part.name} trong kho đồ!`, 'info');
          return lot;
        }
        const nextBid = lot.leader === null ? lot.currentBid : lot.currentBid + lot.bidStep;
        if (nextBid >= lot.buyoutPrice) {
          // Auto buyout if bid reaches buyout price
          const ok = acquireAuctionPart(lot.part.id, lot.buyoutPrice);
          return ok ? { ...lot, currentBid: lot.buyoutPrice, leader: 'player', sold: true, wonByPlayer: true } : lot;
        }
        if (money < nextBid) {
          pushToast(`Bạn cần ${formatMoney(nextBid)} để trả giá món này.`, 'error');
          return lot;
        }
        const remainingSec = (lot.endsAt - Date.now()) / 1000;
        pushToast(`Đã trả giá ${formatMoney(nextBid)} cho ${lot.part.name}!`, 'info');
        return {
          ...lot,
          currentBid: nextBid,
          leader: 'player',
          endsAt: remainingSec < 6 ? lot.endsAt + 4000 : lot.endsAt,
        };
      }),
    );
  };

  const handleBuyout = (lotId: string) => {
    const target = lots.find((l) => l.id === lotId);
    if (!target || target.sold) return;
    if (acquireAuctionPart(target.part.id, target.buyoutPrice)) {
      setLots((prev) =>
        prev.map((l) =>
          l.id === lotId ? { ...l, currentBid: l.buyoutPrice, leader: 'player', sold: true, wonByPlayer: true } : l,
        ),
      );
    }
  };

  const activeLotsCount = useMemo(() => lots.filter((l) => !l.sold).length, [lots]);

  return (
    <div className="space-y-5">
      {/* Repeatable side jobs */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
            <Briefcase className="h-4 w-4 text-emerald-400" />
            Kiếm Tiền Nhanh (Việc Gara Đêm)
          </h3>
          <span className="text-[11px] text-zinc-500">Không tốn lệ phí • Có tiền mua xe ngay</span>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {SIDE_JOBS.map((job) => {
            const Icon = job.icon;
            const readyAt = cooldowns[job.id] ?? 0;
            const remainMs = Math.max(0, readyAt - now);
            const remainSec = Math.ceil(remainMs / 1000);
            const onCooldown = remainMs > 0;
            const pct = onCooldown ? Math.min(100, (1 - remainMs / (job.cooldownSec * 1000)) * 100) : 100;

            return (
              <div
                key={job.id}
                className="panel flex flex-col justify-between gap-3 p-4 transition hover:border-white/20"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10"
                      style={{ backgroundColor: `${job.accent}20`, color: job.accent }}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      +{job.rep} Rep
                    </span>
                  </div>
                  <h4 className="mt-3 text-base font-extrabold text-white">{job.title}</h4>
                  <p className="mt-0.5 text-[11px] font-semibold text-zinc-500">{job.subtitle}</p>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400">{job.description}</p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-500">Thù lao dự kiến</span>
                    <span className="mono-num font-black text-amber-300">
                      {formatMoney(job.minMoney)} – {formatMoney(job.maxMoney)}
                    </span>
                  </div>
                  {onCooldown && (
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, backgroundColor: job.accent }}
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={onCooldown}
                    onClick={() => handleDoJob(job)}
                    className={`w-full justify-center ${
                      onCooldown ? 'btn-ghost cursor-not-allowed opacity-60' : 'btn-primary'
                    }`}
                  >
                    {onCooldown ? (
                      <>
                        <Clock className="h-4 w-4" />
                        Chờ {formatCooldown(remainSec)}
                      </>
                    ) : (
                      <>
                        <Coins className="h-4 w-4" />
                        Làm ngay
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Auction House */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
              <Gavel className="h-4 w-4 text-orange-400" />
              Sàn Đấu Giá Phụ Tùng Đêm
            </h3>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              Săn phụ tùng độ &amp; đồ SBK giá hời hơn trong shop tới 40% — đấu trực tiếp với dân chơi AI.
            </p>
          </div>
          <button
            type="button"
            onClick={refreshLots}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-bold text-zinc-200 transition hover:border-orange-400/40 hover:bg-orange-500/10 hover:text-orange-200 active:scale-95"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Làm mới phiên ({activeLotsCount} đang mở)
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {lots.map((lot) => {
            const { part } = lot;
            const stageColor = STAGE_COLOR[part.stage];
            const catMeta = CATEGORY_META[part.category];
            const ownedAlready = hasPart(inventory, part.id);
            const remainSec = Math.max(0, Math.ceil((lot.endsAt - now) / 1000));
            const nextBid = lot.leader === null ? lot.currentBid : lot.currentBid + lot.bidStep;
            const isLeading = lot.leader === 'player';
            const discountPct = Math.round((1 - lot.buyoutPrice / part.price) * 100);

            return (
              <div
                key={lot.id}
                className={`panel relative flex flex-col justify-between gap-3 p-4 transition ${
                  lot.sold
                    ? lot.wonByPlayer
                      ? 'border-emerald-500/40 bg-emerald-500/[0.05]'
                      : 'border-white/[0.06] opacity-60'
                    : isLeading
                      ? 'border-cyan-400/50 bg-cyan-500/[0.05] shadow-[0_0_24px_-12px_rgba(6,182,212,0.7)]'
                      : 'border-white/[0.08] hover:border-orange-400/40'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-night-950"
                          style={{ backgroundColor: stageColor }}
                        >
                          {STAGE_LABEL[part.stage]}
                        </span>
                        <span className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                          {catMeta.short}
                        </span>
                        <span className="text-[10px] font-semibold text-zinc-500">{part.brand}</span>
                      </div>
                      <h4 className="mt-1.5 text-base font-bold text-white">{part.name}</h4>
                    </div>

                    <span
                      className={`mono-num inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                        lot.sold
                          ? 'border-white/10 bg-white/5 text-zinc-400'
                          : remainSec <= 10
                            ? 'border-red-500/40 bg-red-500/15 text-red-300 animate-pulse'
                            : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
                      }`}
                    >
                      <Timer className="h-3 w-3" />
                      {lot.sold ? (lot.wonByPlayer ? 'ĐÃ TRÚNG' : 'ĐÃ BÁN') : `${remainSec}s`}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-zinc-400">{part.description}</p>

                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/[0.06] bg-night-950/60 p-2.5 text-center">
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Giá Shop</div>
                      <div className="mono-num mt-0.5 text-xs font-semibold text-zinc-400 line-through">
                        {formatMoney(part.price)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">Giá Hiện Tại</div>
                      <div className="mono-num mt-0.5 text-sm font-black text-orange-300">
                        {formatMoney(lot.currentBid)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-500">
                        Mua Đứt (−{discountPct}%)
                      </div>
                      <div className="mono-num mt-0.5 text-xs font-bold text-emerald-300">
                        {formatMoney(lot.buyoutPrice)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1 text-zinc-400">
                      <Flame className="h-3 w-3 text-orange-400" />
                      {lot.leader === null ? (
                        'Chưa có ai trả giá'
                      ) : isLeading ? (
                        <span className="font-bold text-cyan-300">Bạn đang dẫn đầu!</span>
                      ) : (
                        <>
                          Đang dẫn: <span className="font-bold text-zinc-200">{lot.leader}</span>
                        </>
                      )}
                    </span>
                    <span className="font-semibold text-zinc-500">
                      {ownedAlready && !lot.wonByPlayer ? 'Đã có sẵn' : part.tag}
                    </span>
                  </div>
                </div>

                {/* Action buttons */}
                {lot.sold ? (
                  <div
                    className={`rounded-xl border px-3 py-2 text-center text-xs font-bold ${
                      lot.wonByPlayer
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-white/[0.06] bg-white/[0.02] text-zinc-500'
                    }`}
                  >
                    {lot.wonByPlayer
                      ? `Đã chuyển ${part.name} vào kho đồ Gara!`
                      : `Phiên đã chốt cho ${lot.leader ?? 'người khác'}. Bấm làm mới để săn món khác.`}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={ownedAlready || isLeading || money < nextBid}
                      onClick={() => handleBid(lot.id)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition active:scale-95 ${
                        ownedAlready || isLeading || money < nextBid
                          ? 'cursor-not-allowed border border-white/10 bg-white/[0.03] text-zinc-500'
                          : 'bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-[0_6px_18px_-8px_rgba(249,115,22,0.9)] hover:from-orange-400 hover:to-orange-500'
                      }`}
                    >
                      <Gavel className="h-3.5 w-3.5" />
                      {isLeading ? 'Đang dẫn' : `Trả ${formatMoney(nextBid)}`}
                    </button>
                    <button
                      type="button"
                      disabled={ownedAlready || money < lot.buyoutPrice}
                      onClick={() => handleBuyout(lot.id)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition active:scale-95 ${
                        ownedAlready || money < lot.buyoutPrice
                          ? 'cursor-not-allowed border-white/10 bg-white/[0.03] text-zinc-500'
                          : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                      }`}
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Mua đứt
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
