import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { ArrowUp, Wind, Zap } from 'lucide-react';
import type { RaceLoopControls } from '../../hooks/useRaceLoop';

interface RaceControlsProps {
  controls: RaceLoopControls;
  showHints: boolean;
  disabled?: boolean;
}

function triggerHaptic(ms = 12): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(ms);
    }
  } catch {
    // Ignore unsupported vibration API errors.
  }
}

function HoldButton({
  onDown,
  onUp,
  className,
  children,
  label,
  disabled,
}: {
  onDown: () => void;
  onUp: () => void;
  className: string;
  children: ReactNode;
  label: string;
  disabled?: boolean;
}) {
  const handleDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (disabled) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture can fail if the pointer is no longer active.
    }
    triggerHaptic(10);
    onDown();
  };
  const handleUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (disabled) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    onUp();
  };
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={() => {
        if (!disabled) onUp();
      }}
      onContextMenu={(e) => e.preventDefault()}
      className={`race-control touch-none select-none ${className}`}
    >
      {children}
    </button>
  );
}

function TapButton({
  onTap,
  className,
  children,
  label,
  disabled,
}: {
  onTap: () => void;
  className: string;
  children: ReactNode;
  label: string;
  disabled?: boolean;
}) {
  const handleDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (disabled) return;
    triggerHaptic(18);
    onTap();
  };
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onPointerDown={handleDown}
      onContextMenu={(e) => e.preventDefault()}
      className={`race-control touch-none select-none ${className}`}
    >
      {children}
    </button>
  );
}

export function RaceControls({ controls, showHints, disabled = false }: RaceControlsProps) {
  return (
    <>
      {/* ── Touch controls (below lg) ─────────────────────────────────────── */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
        {/* Left: tuck + NOS */}
        <div className="pointer-events-auto flex items-end gap-2.5">
          <HoldButton
            onDown={() => controls.setTuck(true)}
            onUp={() => controls.setTuck(false)}
            disabled={disabled}
            label="Núp gió"
            className="flex h-[74px] w-[74px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-cyan-400/40 bg-cyan-950/70 text-cyan-200 shadow-[0_0_20px_-6px_rgba(6,182,212,0.8)] backdrop-blur-md transition active:scale-95 active:bg-cyan-500/35 disabled:opacity-40"
          >
            <Wind className="h-6 w-6" />
            <span className="text-[10px] font-black uppercase tracking-wider">Núp Gió</span>
          </HoldButton>
          <TapButton
            onTap={() => controls.requestNitro()}
            disabled={disabled}
            label="Dùng NOS"
            className="flex h-[86px] w-[68px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-blue-400/50 bg-blue-950/75 text-blue-200 shadow-[0_0_22px_-6px_rgba(59,130,246,0.9)] backdrop-blur-md transition active:scale-95 active:bg-blue-500/40 disabled:opacity-40"
          >
            <Zap className="h-6 w-6" />
            <span className="text-[10px] font-black uppercase tracking-wider">NOS</span>
          </TapButton>
        </div>

        {/* Right: shift + throttle */}
        <div className="pointer-events-auto flex items-end gap-2.5">
          <TapButton
            onTap={() => controls.requestShift()}
            disabled={disabled}
            label="Sang số"
            className="flex h-[96px] w-[84px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-emerald-400/50 bg-emerald-950/75 text-emerald-200 shadow-[0_0_22px_-6px_rgba(34,197,94,0.9)] backdrop-blur-md transition active:scale-95 active:bg-emerald-500/40 disabled:opacity-40"
          >
            <ArrowUp className="h-7 w-7" />
            <span className="text-[11px] font-black uppercase tracking-wider">Sang Số</span>
          </TapButton>
          <HoldButton
            onDown={() => controls.setThrottle(true)}
            onUp={() => controls.setThrottle(false)}
            disabled={disabled}
            label="Giữ ga"
            className="flex h-[112px] w-[104px] flex-col items-center justify-center gap-1 rounded-full border-[3px] border-orange-300/70 bg-gradient-to-b from-orange-500 to-orange-700 text-white shadow-[0_0_34px_-4px_rgba(249,115,22,0.95)] backdrop-blur-md transition active:scale-95 active:from-orange-400 active:to-orange-600 disabled:opacity-40"
          >
            <span className="font-display text-2xl font-black uppercase leading-none tracking-wide">GA</span>
            <span className="text-[9px] font-bold uppercase tracking-widest text-orange-100/85">Giữ để tăng tốc</span>
          </HoldButton>
        </div>
      </div>

      {/* ── Desktop keyboard hints (lg+) ──────────────────────────────────── */}
      {showHints && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 hidden justify-center lg:flex">
          <div className="flex items-center gap-4 rounded-xl border border-white/10 bg-black/55 px-4 py-1.5 text-[11px] font-semibold text-zinc-300 backdrop-blur-md">
            <span className="flex items-center gap-1.5">
              <kbd className="rounded-md border border-orange-400/40 bg-orange-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-200">
                Space
              </kbd>
              Giữ ga
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                W
              </kbd>
              /
              <kbd className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                ↑
              </kbd>
              Sang số
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded-md border border-cyan-400/40 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200">
                Shift
              </kbd>
              Núp gió
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded-md border border-blue-400/40 bg-blue-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-200">
                N
              </kbd>
              NOS
            </span>
          </div>
        </div>
      )}
    </>
  );
}
