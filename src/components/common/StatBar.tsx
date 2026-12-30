import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

export type DeltaTone = 'good' | 'bad' | 'neutral';

export interface StatBarProps {
  label: string;
  value: string;
  /** 0..100 fill percentage */
  pct: number;
  color?: string;
  delta?: string;
  deltaTone?: DeltaTone;
  hint?: string;
  icon?: ReactNode;
  compact?: boolean;
}

const TONE_TEXT: Record<DeltaTone, string> = {
  good: 'text-emerald-400',
  bad: 'text-red-400',
  neutral: 'text-zinc-400',
};

const TONE_BG: Record<DeltaTone, string> = {
  good: 'bg-emerald-500/10 border-emerald-500/25',
  bad: 'bg-red-500/10 border-red-500/25',
  neutral: 'bg-white/[0.04] border-white/10',
};

export function StatBar({
  label,
  value,
  pct,
  color = '#f97316',
  delta,
  deltaTone = 'neutral',
  hint,
  icon,
  compact = false,
}: StatBarProps) {
  const safePct = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  const DeltaIcon = deltaTone === 'good' ? ArrowUpRight : deltaTone === 'bad' ? ArrowDownRight : Minus;

  return (
    <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          {icon}
          <span className="truncate">{label}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <span className="mono-num text-sm font-bold text-zinc-100">{value}</span>
          {delta && (
            <span
              className={`mono-num inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${TONE_BG[deltaTone]} ${TONE_TEXT[deltaTone]}`}
            >
              <DeltaIcon className="h-3 w-3" />
              {delta}
            </span>
          )}
        </span>
      </div>
      <div className={`relative overflow-hidden rounded-full bg-white/[0.06] ${compact ? 'h-1.5' : 'h-2'}`}>
        <div
          className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out"
          style={{
            width: `${safePct}%`,
            background: `linear-gradient(90deg, ${color}99, ${color})`,
            boxShadow: `0 0 10px ${color}80`,
          }}
        />
        <div className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/20 to-transparent opacity-40" />
      </div>
      {hint && <p className="text-[11px] leading-snug text-zinc-500">{hint}</p>}
    </div>
  );
}
