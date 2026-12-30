import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { RaceConfig, RaceOutcome, RaceSnapshot } from '../types/race';
import type { WearDelta } from '../game/physics';
import { RaceEngine } from '../game/raceEngine';

export interface UseRaceLoopOptions {
  canvasRef: RefObject<HTMLCanvasElement>;
  config: RaceConfig | null;
  screenShake: boolean;
  onFinish: (outcome: RaceOutcome, wearDelta: WearDelta) => void;
}

export interface RaceLoopControls {
  setThrottle: (pressed: boolean) => void;
  setTuck: (pressed: boolean) => void;
  requestShift: () => void;
  requestNitro: () => void;
}

export interface UseRaceLoopResult {
  snapshot: RaceSnapshot | null;
  controls: RaceLoopControls;
}

/**
 * Bridge between React UI and the imperative RaceEngine.
 * - Creates/destroys the engine whenever the active RaceConfig changes.
 * - Forwards throttled snapshots (~22 Hz) into React state for the HUD.
 * - Exposes touch control methods bound to the live engine.
 */
export function useRaceLoop({
  canvasRef,
  config,
  screenShake,
  onFinish,
}: UseRaceLoopOptions): UseRaceLoopResult {
  const [snapshot, setSnapshot] = useState<RaceSnapshot | null>(null);
  const engineRef = useRef<RaceEngine | null>(null);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const screenShakeRef = useRef(screenShake);
  screenShakeRef.current = screenShake;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!config || !canvas) {
      // Keep the last snapshot around so the final HUD stays visible behind
      // the result modal after the race has finished.
      return;
    }

    setSnapshot(null);
    const engine = new RaceEngine({
      canvas,
      config,
      screenShake: screenShakeRef.current,
      onSnapshot: (next) => {
        // Ignore late frames from an engine that has already been torn down.
        if (engineRef.current !== engine) return;
        setSnapshot(next);
      },
      onFinish: (outcome, wearDelta) => {
        if (engineRef.current !== engine) return;
        onFinishRef.current(outcome, wearDelta);
      },
    });
    engineRef.current = engine;
    engine.start();

    return () => {
      if (engineRef.current === engine) engineRef.current = null;
      engine.destroy();
    };
  }, [canvasRef, config]);

  // Make sure a destroyed screen never leaves the engine running.
  useEffect(() => {
    return () => {
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  const controls = useMemo<RaceLoopControls>(
    () => ({
      setThrottle: (pressed) => engineRef.current?.setThrottle(pressed),
      setTuck: (pressed) => engineRef.current?.setTuck(pressed),
      requestShift: () => engineRef.current?.requestShift(),
      requestNitro: () => engineRef.current?.requestNitro(),
    }),
    [],
  );

  return { snapshot, controls };
}
