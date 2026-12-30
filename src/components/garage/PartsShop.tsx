import { useMemo, useState } from 'react';
import {
  Check,
  CircleDot,
  Cog,
  Cpu,
  Gauge,
  Lock,
  MoveHorizontal,
  RotateCcw,
  Settings2,
  ShoppingCart,
  Snowflake,
  Wind,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  CATEGORY_META,
  PARTS,
  PART_CATEGORIES,
  PART_MAP,
  STAGE_COLOR,
  STAGE_LABEL,
  STOCK_PART_IDS,
  getPartsByCategory,
} from '../../data/parts';
import type { PartCategory, PartItem } from '../../types/bike';
import { computeBuildDelta, computeBuildStats } from '../../game/physics';
import { hasPart, selectBikeView, useGameStore } from '../../store/useGameStore';
import { getDynamicPartPrice } from '../../systems/worldSystem';
import { formatMoney } from '../../utils/format';

const CATEGORY_ICON: Record<PartCategory, typeof Cog> = {
  engine: Cog,
  exhaust: Wind,
  ecu: Cpu,
  clutch: Settings2,
  tires: CircleDot,
  swingarm: MoveHorizontal,
  cooling: Snowflake,
  nitro: Zap,
  aero: Gauge,
};

type DeltaTone = 'good' | 'bad' | 'neutral';

interface DeltaItem {
  label: string;
  value: string;
  tone: DeltaTone;
}

function toneClass(tone: DeltaTone): string {
  if (tone === 'good') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
  if (tone === 'bad') return 'border-red-500/30 bg-red-500/10 text-red-300';
  return 'border-white/10 bg-white/[0.03] text-zinc-400';
}

function buildDeltas(before: ReturnType<typeof computeBuildStats>, after: ReturnType<typeof computeBuildStats>): DeltaItem[] {
  const d = computeBuildDelta(before, after);
  const out: DeltaItem[] = [];

  const push = (
    label: string,
    amount: number,
    format: (abs: number) => string,
    higherIsBetter: boolean,
  ) => {
    if (Math.abs(amount) < 0.005) return;
    const good = higherIsBetter ? amount > 0 : amount < 0;
    out.push({
      label,
      value: `${amount > 0 ? '+' : '−'}${format(Math.abs(amount))}`,
      tone: good ? 'good' : 'bad',
    });
  };

  push('Công suất', d.hp, (v) => `${v.toFixed(1)} HP`, true);
  push('Mô-men xoắn', d.torque, (v) => `${v.toFixed(1)} Nm`, true);
  push('Trọng lượng', d.weightKg, (v) => `${v.toFixed(1)} kg`, false);
  push('Tốc độ tối đa', d.topSpeedKmh, (v) => `${v.toFixed(1)} km/h`, true);
  push('Độ bám (khô)', d.gripPct, (v) => `${v.toFixed(1)}%`, true);
  push('Ổn định nhiệt', d.heatStability, (v) => `${v.toFixed(0)}%`, true);
  push('Vòng tua Redline', d.redlineRpm, (v) => `${Math.round(v)} RPM`, true);
  push('Thời gian sang số', d.shiftTimeMs, (v) => `${Math.round(v)} ms`, false);
  return out;
}

function ActionButton({
  part,
  livePrice,
  owned,
  equipped,
  canAfford,
  repEnough,
  onBuy,
  onEquip,
  onUnequip,
  size = 'sm',
}: {
  part: PartItem;
  livePrice: number;
  owned: boolean;
  equipped: boolean;
  canAfford: boolean;
  repEnough: boolean;
  onBuy: () => void;
  onEquip: () => void;
  onUnequip: () => void;
  size?: 'sm' | 'md';
}) {
  const base = size === 'md' ? 'px-4 py-2 text-sm' : 'px-3 py-1.5 text-xs';
  const cls = `inline-flex items-center justify-center gap-1.5 rounded-lg font-bold transition active:scale-95 ${base}`;

  if (equipped) {
    return (
      <div className="flex items-center gap-2">
        <span className={`${cls} cursor-default border border-emerald-500/40 bg-emerald-500/15 text-emerald-300`}>
          <Check className="h-3.5 w-3.5" />
          Đang lắp
        </span>
        {part.stage > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUnequip();
            }}
            className={`${cls} border border-white/10 bg-white/[0.04] text-zinc-300 hover:border-white/25 hover:bg-white/[0.08]`}
          >
            Tháo về zin
          </button>
        )}
      </div>
    );
  }

  if (owned) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onEquip();
        }}
        className={`${cls} bg-gradient-to-b from-cyan-500 to-cyan-600 text-night-950 shadow-[0_6px_18px_-8px_rgba(6,182,212,0.9)] hover:from-cyan-400 hover:to-cyan-500`}
      >
        <Wrench className="h-3.5 w-3.5" />
        Lắp vào xe
      </button>
    );
  }

  const lockedRep = !repEnough;
  const poor = repEnough && !canAfford;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={lockedRep || poor}
        onClick={(e) => {
          e.stopPropagation();
          onBuy();
        }}
        className={`${cls} ${
          lockedRep || poor
            ? 'cursor-not-allowed border border-white/10 bg-white/[0.03] text-zinc-500'
            : 'bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-[0_6px_18px_-8px_rgba(249,115,22,0.9)] hover:from-orange-400 hover:to-orange-500'
        }`}
      >
        {lockedRep ? <Lock className="h-3.5 w-3.5" /> : <ShoppingCart className="h-3.5 w-3.5" />}
        {lockedRep ? `Cần ${part.minRep} Rep` : `Mua • ${formatMoney(livePrice)}`}
      </button>
      {poor && <span className="text-[11px] font-semibold text-red-400">Thiếu tiền</span>}
    </div>
  );
}

export function PartsShop() {
  const ownedBikes = useGameStore((state) => state.ownedBikes);
  const selectedBikeId = useGameStore((state) => state.selectedBikeId);
  const money = useGameStore((state) => state.money);
  const rep = useGameStore((state) => state.rep);
  const inventory = useGameStore((state) => state.inventory);
  const world = useGameStore((state) => state.world);
  const buyPart = useGameStore((state) => state.buyPart);
  const equipPart = useGameStore((state) => state.equipPart);

  const [category, setCategory] = useState<PartCategory>('engine');
  const [previewPartId, setPreviewPartId] = useState<string | null>(null);

  const view = useMemo(
    () => selectBikeView({ ownedBikes, selectedBikeId }),
    [ownedBikes, selectedBikeId],
  );

  const currentBuild = useMemo(() => {
    if (!view) return null;
    return computeBuildStats(view.bike, view.owned.equipped, view.owned.tuning, view.owned.wear, PARTS);
  }, [view]);

  const parts = useMemo(() => getPartsByCategory(category), [category]);
  const previewPart = previewPartId ? parts.find((p) => p.id === previewPartId) ?? null : null;

  const previewDeltas = useMemo<DeltaItem[]>(() => {
    if (!view || !currentBuild || !previewPart) return [];
    if (view.owned.equipped[category] === previewPart.id) return [];
    const nextEquipped = { ...view.owned.equipped, [category]: previewPart.id };
    const candidate = computeBuildStats(view.bike, nextEquipped, view.owned.tuning, view.owned.wear, PARTS);
    return buildDeltas(currentBuild, candidate);
  }, [view, currentBuild, previewPart, category]);

  if (!view || !currentBuild) return null;

  const equippedId = view.owned.equipped[category];

  const modEntries = useMemo(() => {
    return PART_CATEGORIES.map((cat) => {
      const part = partsForCategory(cat, view.owned.equipped[cat]);
      return { cat, part, isMod: part.stage > 0 };
    });
  }, [view.owned.equipped]);

  const moddedCount = modEntries.filter((e) => e.isMod).length;
  const buildValue = modEntries.reduce((sum, e) => sum + e.part.price, 0);

  const handleStripAll = () => {
    for (const entry of modEntries) {
      if (entry.isMod) {
        equipPart(STOCK_PART_IDS[entry.cat]);
      }
    }
    setPreviewPartId(null);
  };

  const handleCategory = (next: PartCategory) => {
    setCategory(next);
    setPreviewPartId(null);
  };

  const handleEquip = (partId: string) => {
    const ok = equipPart(partId);
    if (ok) setPreviewPartId(null);
  };

  return (
    <div className="space-y-4">
      {/* Installed build summary & quick strip-to-stock workbench bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-night-950/60 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-zinc-100">
            <Wrench className="h-3.5 w-3.5 text-orange-400" />
            Đã độ: <span className="mono-num text-orange-300">{moddedCount}/{PART_CATEGORIES.length}</span> món
          </span>
          <span className="text-zinc-600">•</span>
          <span className="text-zinc-400">
            Giá trị đồ chơi: <span className="mono-num font-bold text-amber-300">{formatMoney(buildValue)}</span>
          </span>
        </div>
        <button
          type="button"
          disabled={moddedCount === 0}
          onClick={handleStripAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-bold text-zinc-300 transition hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-200 disabled:cursor-not-allowed disabled:opacity-35"
          title="Tháo tất cả phụ tùng độ về lại kho đồ, trả xe về cấu hình Zin"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Tháo tất cả về zin
        </button>
      </div>

      {/* Category picker */}
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-9">
        {PART_CATEGORIES.map((cat) => {
          const Icon = CATEGORY_ICON[cat];
          const active = cat === category;
          const eqPart = partsForCategory(cat, view.owned.equipped[cat]);
          const stageColor = STAGE_COLOR[eqPart.stage];
          return (
            <button
              key={cat}
              type="button"
              onClick={() => handleCategory(cat)}
              className={`relative flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-center transition-all active:scale-[0.97] ${
                active
                  ? 'border-white/25 bg-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'border-white/[0.06] bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.05]'
              }`}
            >
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg"
                style={{
                  backgroundColor: active ? `${categoryAccent(cat)}26` : 'rgba(255,255,255,0.04)',
                  color: active ? categoryAccent(cat) : '#a1a1aa',
                }}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className={`text-[11px] font-bold leading-tight ${active ? 'text-white' : 'text-zinc-400'}`}>
                {categoryShort(cat)}
              </span>
              <span
                className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: stageColor, boxShadow: eqPart.stage > 0 ? `0 0 6px ${stageColor}` : 'none' }}
                title={`Đang lắp: ${STAGE_LABEL[eqPart.stage]}`}
              />
            </button>
          );
        })}
      </div>

      {/* Category heading */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-extrabold text-white">{categoryLabel(category)}</h3>
          {(() => {
            const mult = world.priceMultipliers[category] ?? 1;
            const pct = Math.round((mult - 1) * 100);
            if (Math.abs(pct) < 2) return null;
            return (
              <span
                className={`mono-num rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                  pct > 0
                    ? 'border-rose-500/35 bg-rose-500/15 text-rose-300'
                    : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {pct > 0 ? `↑ +${pct}% hôm nay` : `↓ ${pct}% hôm nay`}
              </span>
            );
          })()}
        </div>
        <p className="text-xs text-zinc-500">{categoryBlurb(category)}</p>
      </div>

      {/* Comparison panel */}
      {previewPart && (
        <div className="animate-slideUp rounded-xl border border-white/10 bg-night-950/70 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-night-950"
                  style={{ backgroundColor: STAGE_COLOR[previewPart.stage] }}
                >
                  {STAGE_LABEL[previewPart.stage]}
                </span>
                <span className="truncate text-sm font-bold text-white">{previewPart.name}</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500">
                So với cấu hình hiện tại đang lắp trên {view.bike.name}
              </p>
            </div>
            <ActionButton
              part={previewPart}
              livePrice={getDynamicPartPrice(previewPart.price, previewPart.category, world)}
              owned={hasPart(inventory, previewPart.id)}
              equipped={equippedId === previewPart.id}
              canAfford={money >= getDynamicPartPrice(previewPart.price, previewPart.category, world)}
              repEnough={rep >= previewPart.minRep}
              onBuy={() => buyPart(previewPart.id)}
              onEquip={() => handleEquip(previewPart.id)}
              onUnequip={() => handleEquip(stockIdFor(category))}
              size="md"
            />
          </div>

          {equippedId === previewPart.id ? (
            <p className="mt-3 text-xs font-medium text-emerald-300/90">
              Phụ tùng này đang được lắp trên xe — không có thay đổi thêm.
            </p>
          ) : previewDeltas.length === 0 ? (
            <p className="mt-3 text-xs text-zinc-500">Không làm thay đổi thông số vận hành.</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {previewDeltas.map((item) => (
                <span
                  key={item.label}
                  className={`mono-num inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold ${toneClass(item.tone)}`}
                >
                  <span className="font-medium opacity-70">{item.label}</span>
                  {item.value}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Part cards */}
      <div className="grid gap-2.5 md:grid-cols-2">
        {parts.map((part) => {
          const owned = hasPart(inventory, part.id);
          const equipped = equippedId === part.id;
          const selected = previewPartId === part.id;
          const livePrice = getDynamicPartPrice(part.price, part.category, world);
          const canAfford = money >= livePrice;
          const repEnough = rep >= part.minRep;
          const priceDiffPct = part.price > 0 ? Math.round(((livePrice - part.price) / part.price) * 100) : 0;
          const stageColor = STAGE_COLOR[part.stage];
          return (
            <div
              key={part.id}
              role="button"
              tabIndex={0}
              onClick={() => setPreviewPartId(selected ? null : part.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPreviewPartId(selected ? null : part.id);
                }
              }}
              className={`group relative cursor-pointer rounded-xl border p-3.5 transition-all ${
                selected
                  ? 'border-orange-400/60 bg-orange-500/[0.07] shadow-[0_0_24px_-10px_rgba(249,115,22,0.65)]'
                  : equipped
                    ? 'border-emerald-500/30 bg-emerald-500/[0.04] hover:border-emerald-400/50'
                    : 'border-white/[0.07] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-night-950"
                      style={{ backgroundColor: stageColor }}
                    >
                      {STAGE_LABEL[part.stage]}
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {part.brand}
                    </span>
                  </div>
                  <h4 className="mt-1.5 text-sm font-bold leading-tight text-white">{part.name}</h4>
                </div>
                <div className="shrink-0 text-right">
                  {owned ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      <Check className="h-3 w-3" />
                      Trong kho
                    </span>
                  ) : (
                    <div className="flex flex-col items-end">
                      <span className="mono-num text-sm font-extrabold text-amber-300">
                        {formatMoney(livePrice)}
                      </span>
                      {Math.abs(priceDiffPct) >= 2 && (
                        <span
                          className={`mono-num text-[9px] font-bold ${
                            priceDiffPct > 0 ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {priceDiffPct > 0 ? `↑ +${priceDiffPct}%` : `↓ ${priceDiffPct}%`}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-zinc-400">{part.description}</p>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-zinc-300">
                  <Zap className="h-3 w-3 text-orange-400" />
                  {part.tag}
                </span>
                <ActionButton
                  part={part}
                  livePrice={livePrice}
                  owned={owned}
                  equipped={equipped}
                  canAfford={canAfford}
                  repEnough={repEnough}
                  onBuy={() => buyPart(part.id)}
                  onEquip={() => handleEquip(part.id)}
                  onUnequip={() => handleEquip(stockIdFor(category))}
                />
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] leading-relaxed text-zinc-500">
        Mẹo: bấm vào từng món đồ để xem trước chênh lệch chỉ số trước khi mua. Đồ đã mua nằm trong kho chung và lắp
        được cho mọi dòng xe. Hạng Race Spec cần Rep cao để mở khóa.
      </p>
    </div>
  );
}

// Small local helpers kept here to avoid scattering data lookups in JSX.
function categoryLabel(cat: PartCategory): string {
  return CATEGORY_META[cat].label;
}
function categoryShort(cat: PartCategory): string {
  return CATEGORY_META[cat].short;
}
function categoryBlurb(cat: PartCategory): string {
  return CATEGORY_META[cat].blurb;
}
function categoryAccent(cat: PartCategory): string {
  return CATEGORY_META[cat].accent;
}
function stockIdFor(cat: PartCategory): string {
  return STOCK_PART_IDS[cat];
}
function partsForCategory(cat: PartCategory, partId: string): PartItem {
  return PART_MAP[partId] ?? getPartsByCategory(cat)[0];
}
