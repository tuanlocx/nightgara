import { useMemo, useState } from 'react';
import { Check, Lock } from 'lucide-react';
import { BIKE_SEGMENTS, BIKES } from '../../data/bikes';
import type { BikeSegment, OwnedBike } from '../../types/bike';
import { formatMoney } from '../../utils/format';

interface BikeSelectorProps {
  ownedBikes: OwnedBike[];
  rep: number;
  /** Bike currently shown in the showroom (owned selected or unowned preview). */
  shownBikeId: string;
  onPick: (bikeId: string) => void;
}

type SegmentFilter = 'all' | BikeSegment;

export function BikeSelector({ ownedBikes, rep, shownBikeId, onPick }: BikeSelectorProps) {
  const ownedIds = useMemo(() => new Set(ownedBikes.map((bike) => bike.bikeId)), [ownedBikes]);
  const [filter, setFilter] = useState<SegmentFilter>('all');

  const filteredBikes = useMemo(
    () => (filter === 'all' ? BIKES : BIKES.filter((bike) => bike.segment === filter)),
    [filter],
  );

  return (
    <div className="space-y-2.5">
      {/* Segment filter pills */}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition active:scale-95 ${
            filter === 'all'
              ? 'border-orange-500/60 bg-orange-500/15 text-orange-200'
              : 'border-white/[0.08] bg-white/[0.025] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
          }`}
        >
          Tất cả ({BIKES.length})
        </button>
        {BIKE_SEGMENTS.map((seg) => {
          const count = BIKES.filter((b) => b.segment === seg).length;
          const active = filter === seg;
          return (
            <button
              key={seg}
              type="button"
              onClick={() => setFilter(seg)}
              className={`shrink-0 rounded-full border px-3 py-1 text-[11px] font-bold transition active:scale-95 ${
                active
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                  : 'border-white/[0.08] bg-white/[0.025] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
              }`}
            >
              {seg} ({count})
            </button>
          );
        })}
      </div>

      {/* Bike cards */}
      <div className="no-scrollbar -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1 sm:grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 sm:overflow-visible">
        {filteredBikes.map((bike) => {
          const owned = ownedIds.has(bike.id);
          const active = shownBikeId === bike.id;
          const lockedByRep = !owned && rep < bike.minRep;
          return (
            <button
              key={bike.id}
              type="button"
              onClick={() => onPick(bike.id)}
              className={`group relative min-w-[172px] shrink-0 snap-start rounded-xl border p-3 text-left transition-all duration-150 active:scale-[0.98] sm:min-w-0 ${
                active
                  ? 'border-orange-500/60 bg-gradient-to-b from-orange-500/[0.16] to-transparent shadow-[0_0_22px_-8px_rgba(249,115,22,0.65)]'
                  : 'border-white/[0.07] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
              }`}
              aria-pressed={active}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/10"
                  style={{ backgroundColor: bike.colorHint }}
                />
                {owned ? (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                      active ? 'bg-orange-500 text-white' : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {active && <Check className="h-2.5 w-2.5" />}
                    {active ? 'Đang xem' : 'Sở hữu'}
                  </span>
                ) : lockedByRep ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-1.5 py-0.5 text-[9px] font-bold text-red-300">
                    <Lock className="h-2.5 w-2.5" />
                    {bike.minRep} Rep
                  </span>
                ) : (
                  <span className="rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300">
                    Cửa hàng
                  </span>
                )}
              </div>
              <div className="mt-2 truncate text-sm font-bold text-zinc-100">{bike.name}</div>
              <div className="mt-0.5 flex items-center justify-between gap-1.5">
                <span className="truncate text-[11px] text-zinc-500">{bike.nickname}</span>
                <span className="shrink-0 rounded bg-white/[0.05] px-1.5 py-0.5 text-[9px] font-semibold text-zinc-400">
                  {bike.segment}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="mono-num font-semibold text-zinc-400">
                  {bike.displacementCc}cc • {bike.gears} số
                </span>
                {owned ? (
                  <span className="font-semibold text-emerald-400/80">Đã có</span>
                ) : (
                  <span className="mono-num font-bold text-amber-300">{formatMoney(bike.price)}</span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
