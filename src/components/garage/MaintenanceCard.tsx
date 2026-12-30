import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, HeartPulse, Wrench } from 'lucide-react';
import type { BikeModel, OwnedBike } from '../../types/bike';
import { computeRepairQuote } from '../../game/physics';
import { useGameStore, type RepairTarget } from '../../store/useGameStore';
import { formatMoney } from '../../utils/format';

interface MaintenanceCardProps {
  bike: BikeModel;
  owned: OwnedBike;
}

interface HealthRow {
  key: 'engine' | 'tire' | 'clutch';
  label: string;
  hint: string;
  value: number;
  color: string;
}

function healthColor(value: number): string {
  if (value >= 75) return '#22c55e';
  if (value >= 50) return '#eab308';
  if (value >= 25) return '#f97316';
  return '#ef4444';
}

function healthLabel(value: number): string {
  if (value >= 90) return 'Như mới';
  if (value >= 75) return 'Tốt';
  if (value >= 50) return 'Chớm yếu';
  if (value >= 25) return 'Xuống cấp';
  return 'Nguy hiểm';
}

export function MaintenanceCard({ bike, owned }: MaintenanceCardProps) {
  const money = useGameStore((state) => state.money);
  const repairBike = useGameStore((state) => state.repairBike);
  const quote = useMemo(() => computeRepairQuote(bike, owned.wear), [bike, owned.wear]);

  const rows: HealthRow[] = [
    {
      key: 'engine',
      label: 'Máy',
      hint: 'Giảm công suất & tăng nhiệt khi hao mòn',
      value: owned.wear.engineHealth,
      color: healthColor(owned.wear.engineHealth),
    },
    {
      key: 'tire',
      label: 'Lốp',
      hint: 'Giảm độ bám, dễ trượt bánh và bốc đầu',
      value: owned.wear.tireHealth,
      color: healthColor(owned.wear.tireHealth),
    },
    {
      key: 'clutch',
      label: 'Nồi',
      hint: 'Sang số chậm hơn khi nồi mòn',
      value: owned.wear.clutchHealth,
      color: healthColor(owned.wear.clutchHealth),
    },
  ];

  const repairLabels: Record<Exclude<RepairTarget, 'all'>, string> = {
    engine: 'Sửa máy',
    tire: 'Thay lốp',
    clutch: 'Làm nồi',
  };

  const anyCost = quote.total > 0;
  const canAfford = (cost: number) => cost > 0 && money >= cost;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-100">
          <HeartPulse className="h-4 w-4 text-emerald-400" />
          Tình trạng xe {bike.name}
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
          <span>Hệ số sửa chữa:</span>
          <span className="mono-num font-bold text-zinc-300">×{bike.repairCostFactor.toFixed(2)}</span>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {rows.map((row) => {
          const cost = quote[row.key];
          const affordable = canAfford(cost);
          const healthy = cost <= 0;
          return (
            <div key={row.key} className="panel-tight space-y-2.5 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-zinc-100">{row.label}</div>
                  <div className="text-[10px] text-zinc-500">{row.hint}</div>
                </div>
                <div className="text-right">
                  <div className="mono-num text-lg font-black" style={{ color: row.color }}>
                    {Math.round(row.value)}%
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: row.color }}>
                    {healthLabel(row.value)}
                  </div>
                </div>
              </div>
              <div className="relative h-2.5 overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500"
                  style={{
                    width: `${Math.max(0, Math.min(100, row.value))}%`,
                    background: `linear-gradient(90deg, ${row.color}aa, ${row.color})`,
                    boxShadow: `0 0 10px ${row.color}70`,
                  }}
                />
              </div>
              <button
                type="button"
                disabled={healthy || !affordable}
                onClick={() => repairBike(row.key)}
                className={`flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition active:scale-[0.98] ${
                  healthy
                    ? 'cursor-default border border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-300/80'
                    : affordable
                      ? 'border border-white/10 bg-white/[0.06] text-zinc-100 hover:border-orange-400/50 hover:bg-orange-500/15 hover:text-orange-200'
                      : 'cursor-not-allowed border border-white/[0.06] bg-white/[0.02] text-zinc-600'
                }`}
              >
                {healthy ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Còn tốt — không cần sửa
                  </>
                ) : (
                  <>
                    <Wrench className="h-3.5 w-3.5" />
                    {repairLabels[row.key]} • {formatMoney(cost)}
                    {!affordable && <span className="text-red-400">(thiếu tiền)</span>}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Full service bundle */}
      <div
        className={`flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
          anyCost ? 'border-orange-400/25 bg-orange-500/[0.05]' : 'border-white/[0.06] bg-white/[0.02]'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-bold text-zinc-100">
            <Wrench className="h-4 w-4 text-orange-400" />
            Bảo dưỡng toàn bộ
            {quote.total - quote.bundle > 0 && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                Tiết kiệm {formatMoney(quote.total - quote.bundle)}
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
            {quote.total === 0
              ? 'Cả ba hạng mục đều đang ở trạng thái tốt nhất.'
              : 'Phục hồi 100% Máy, Lốp và Nồi về như mới. Bảo dưỡng từ 2 hạng mục trở lên được giảm 10%.'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {quote.total > 0 && quote.bundle < quote.total && (
            <span className="mono-num text-xs text-zinc-500 line-through">{formatMoney(quote.total)}</span>
          )}
          <button
            type="button"
            disabled={!anyCost || !canAfford(quote.bundle)}
            onClick={() => repairBike('all')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition active:scale-[0.98] ${
              anyCost && canAfford(quote.bundle)
                ? 'bg-gradient-to-b from-orange-500 to-orange-600 text-white shadow-[0_8px_22px_-8px_rgba(249,115,22,0.9)] hover:from-orange-400 hover:to-orange-500'
                : 'cursor-not-allowed border border-white/[0.07] bg-white/[0.03] text-zinc-600'
            }`}
          >
            {anyCost && !canAfford(quote.bundle) ? (
              <AlertTriangle className="h-4 w-4 text-red-400" />
            ) : (
              <Wrench className="h-4 w-4" />
            )}
            {quote.total === 0 ? 'Xe đang hoàn hảo' : `Bảo dưỡng • ${formatMoney(quote.bundle)}`}
          </button>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-zinc-500">
        Mỗi trận đua đều làm hao mòn xe. Máy yếu đi làm giảm công suất, lốp mòn làm giảm độ bám, nồi mòn làm chậm
        nhịp sang số. Nhớ bảo dưỡng trước những trận then chốt!
      </p>
    </div>
  );
}
