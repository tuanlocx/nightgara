import { useCallback, useEffect, useRef, useState } from 'react';
import { LogOut, X } from 'lucide-react';
import { useRaceLoop } from '../../hooks/useRaceLoop';
import { useGameStore } from '../../store/useGameStore';
import type { RaceOutcome } from '../../types/race';
import type { WearDelta } from '../../game/physics';
import { RaceHUD } from './RaceHUD';
import { RaceControls } from './RaceControls';
import { RaceResultModal } from './RaceResultModal';

/**
 * Full-screen racing view: owns the canvas element, connects the imperative
 * RaceEngine through useRaceLoop, and layers HUD / touch controls / results
 * on top. Rendered by App whenever a race is active or awaiting its result.
 */
export function RaceCanvas() {
  const config = useGameStore((state) => state.activeRace);
  const lastRaceResult = useGameStore((state) => state.lastRaceResult);
  const finishRace = useGameStore((state) => state.finishRace);
  const dismissRace = useGameStore((state) => state.dismissRace);
  const screenShake = useGameStore((state) => state.settings.screenShake);
  const showHints = useGameStore((state) => state.settings.showHints);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);

  const handleFinish = useCallback(
    (outcome: RaceOutcome, wearDelta: WearDelta) => {
      finishRace(outcome, wearDelta);
    },
    [finishRace],
  );

  const { snapshot, controls } = useRaceLoop({
    canvasRef,
    config,
    screenShake,
    onFinish: handleFinish,
  });

  // Reset the quit confirmation whenever a new race starts.
  useEffect(() => {
    setConfirmQuit(false);
  }, [config]);

  // Escape during a race asks for quit confirmation first.
  useEffect(() => {
    if (!config) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (useGameStore.getState().lastRaceResult) return;
      if (confirmQuit) {
        dismissRace();
      } else {
        setConfirmQuit(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [config, confirmQuit, dismissRace]);

  if (!config && !lastRaceResult) return null;

  const racing = Boolean(config) && !lastRaceResult;
  const finished = snapshot?.phase === 'finished';

  return (
    <div className="race-stage fixed inset-0 z-40 overflow-hidden bg-night-950">
      {/* Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block h-full w-full"
        aria-label="Đường đua đêm"
      />

      {/* Vignette for HUD legibility */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.55)_100%)]" />

      {/* Loading state before the first snapshot arrives */}
      {config && !snapshot && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-night-950/80">
          <div className="flex flex-col items-center gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-orange-500/30 border-t-orange-500" />
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-400">
              Đang vào đường đua...
            </div>
          </div>
        </div>
      )}

      {/* HUD */}
      {snapshot && config && <RaceHUD snapshot={snapshot} config={config} />}

      {/* Controls */}
      {config && !lastRaceResult && (
        <RaceControls controls={controls} showHints={showHints} disabled={finished} />
      )}

      {/* Quit button (two-step confirm) */}
      {racing && !lastRaceResult && (
        <div className="absolute right-2 top-1/2 z-30 -translate-y-1/2">
          {!confirmQuit ? (
            <button
              type="button"
              onClick={() => setConfirmQuit(true)}
              className="flex h-9 w-9 items-center justify-center rounded-l-xl border border-r-0 border-white/10 bg-black/45 text-zinc-400 backdrop-blur-md transition hover:border-red-400/40 hover:bg-red-500/20 hover:text-red-200"
              aria-label="Bỏ cuộc"
              title="Bỏ cuộc (mất lệ phí và tiền cọc)"
            >
              <LogOut className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex flex-col items-end gap-1">
              <button
                type="button"
                onClick={() => dismissRace()}
                className="flex items-center gap-1.5 rounded-l-xl border border-r-0 border-red-400/50 bg-red-600/85 px-2.5 py-2 text-[11px] font-black uppercase tracking-wider text-white shadow-[0_0_18px_rgba(239,68,68,0.6)] backdrop-blur"
              >
                <X className="h-3.5 w-3.5" />
                Bỏ cuộc?
              </button>
              <button
                type="button"
                onClick={() => setConfirmQuit(false)}
                className="rounded-l-lg border border-r-0 border-white/10 bg-black/60 px-2 py-1 text-[10px] font-semibold text-zinc-300 backdrop-blur hover:bg-black/80"
              >
                Ở lại đua
              </button>
            </div>
          )}
        </div>
      )}

      {/* Result modal */}
      {lastRaceResult && <RaceResultModal result={lastRaceResult} />}
    </div>
  );
}
