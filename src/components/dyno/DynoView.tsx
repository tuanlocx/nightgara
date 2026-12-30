import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Flame,
  Gauge,
  HeartPulse,
  Play,
  Sigma,
  Timer,
  Weight,
  Zap,
} from 'lucide-react';
import { PARTS } from '../../data/parts';
import { tuningEquals } from '../../data/bikes';
import type { TuningConfig } from '../../types/bike';
import {
  computeBuildDelta,
  computeBuildStats,
  OVERHEAT_THRESHOLD,
} from '../../game/physics';
import {
  downsampleDynoRun,
  simulateDynoPull,
  type DynoRunSample,
} from '../../game/dyno';
import { getAudioEngine } from '../../game/audio';
import { selectBikeView, useGameStore } from '../../store/useGameStore';
import { formatSigned } from '../../utils/format';
import { DynoChart, type DynoCursor } from './DynoChart';
import { TuningSliders } from './TuningSliders';
import { StatBar, type DeltaTone } from '../common/StatBar';

interface RunResult {
  maxHp: number;
  maxTorque: number;
  gearCount: number;
  durationSec: number;
}

function snapshotDiffers(
  a: { tuning: TuningConfig; equipped: Record<string, string> },
  b: { tuning: TuningConfig; equipped: Record<string, string> },
): boolean {
  if (!tuningEquals(a.tuning, b.tuning)) {
    return true;
  }
  const keys = Object.keys(a.equipped);
  return keys.some((key) => a.equipped[key] !== b.equipped[key]);
}

export function DynoView() {
  const ownedBikes = useGameStore((state) => state.ownedBikes);
  const selectedBikeId = useGameStore((state) => state.selectedBikeId);

  const [running, setRunning] = useState(false);
  const [cursor, setCursor] = useState<DynoCursor | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const rafRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const view = useMemo(
    () => selectBikeView({ ownedBikes, selectedBikeId }),
    [ownedBikes, selectedBikeId],
  );

  const currentBuild = useMemo(() => {
    if (!view) return null;
    return computeBuildStats(view.bike, view.owned.equipped, view.owned.tuning, view.owned.wear, PARTS);
  }, [view]);

  const hasBaseline = useMemo(() => {
    if (!view) return false;
    return snapshotDiffers(
      { tuning: view.owned.tuning, equipped: view.owned.equipped },
      view.owned.dynoBaseline,
    );
  }, [view]);

  const baselineBuild = useMemo(() => {
    if (!view || !hasBaseline) return null;
    return computeBuildStats(
      view.bike,
      view.owned.dynoBaseline.equipped,
      view.owned.dynoBaseline.tuning,
      view.owned.wear,
      PARTS,
    );
  }, [view, hasBaseline]);

  const delta = useMemo(() => {
    if (!baselineBuild || !currentBuild) return null;
    return computeBuildDelta(baselineBuild, currentBuild);
  }, [baselineBuild, currentBuild]);

  // Stop the dyno pull and audio if the component unmounts mid-run.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      getAudioEngine().stopEngine();
    };
  }, []);

  // Reset previous run result when switching bike.
  useEffect(() => {
    setResult(null);
    setCursor(null);
  }, [selectedBikeId]);

  const runDyno = useCallback(() => {
    if (running || !view || !currentBuild) return;
    const audio = getAudioEngine();
    const samples: DynoRunSample[] = downsampleDynoRun(simulateDynoPull(currentBuild), 0.02);
    if (samples.length < 2) return;

    const duration = samples[samples.length - 1].t;
    const exhaustStyle = view.owned.visual.exhaustStyle;
    const cylinders = view.bike.cylinders;
    const redline = currentBuild.redlineRpm;
    const gearCount = currentBuild.gearCount;

    void audio.unlock();
    audio.startEngine(exhaustStyle);
    setResult(null);
    setRunning(true);

    const start = performance.now();
    let sampleIndex = 0;

    const finish = () => {
      rafRef.current = null;
      if (!mountedRef.current) return;
      audio.stopEngine();
      audio.playBackfire('orange');
      setCursor(null);
      setRunning(false);
      setResult({
        maxHp: currentBuild.maxHp,
        maxTorque: currentBuild.maxTorqueNm,
        gearCount,
        durationSec: duration,
      });
    };

    const tick = (now: number) => {
      if (!mountedRef.current) return;
      const elapsed = (now - start) / 1000;
      while (sampleIndex < samples.length - 1 && samples[sampleIndex + 1].t <= elapsed) {
        sampleIndex += 1;
      }
      const sample = samples[sampleIndex];
      if (elapsed >= duration) {
        finish();
        return;
      }
      setCursor({ rpm: sample.rpm, gearIndex: sample.gearIndex, speedKmh: sample.speedKmh });
      audio.updateEngine({
        rpm: sample.rpm,
        throttle: 1,
        redline,
        gearLabel: String(sample.gearIndex + 1),
        exhaustStyle,
        cylinders,
        active: true,
      });
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [running, view, currentBuild]);

  if (!view || !currentBuild) {
    return (
      <div className="panel p-6 text-sm text-zinc-400">
        Chưa có xe trong gara. Hãy quay lại Gara để nhận xe trước khi vào phòng Dyno.
      </div>
    );
  }

  const { bike, owned } = view;

  const makeDelta = (
    value: number | undefined,
    digits: number,
    higherIsBetter: boolean,
    suffix = '',
  ): { text?: string; tone: DeltaTone } => {
    if (value === undefined || Math.abs(value) < 0.005) return { tone: 'neutral' };
    const good = higherIsBetter ? value > 0 : value < 0;
    return {
      text: `${formatSigned(value, digits, suffix)}`,
      tone: good ? 'good' : 'bad',
    };
  };

  const hpDelta = delta ? delta.hp : undefined;
  const tqDelta = delta ? delta.torque : undefined;
  const topDelta = delta ? delta.topSpeedKmh : undefined;
  const gripDelta = delta ? delta.gripPct : undefined;
  const heatDelta = delta ? delta.heatStability : undefined;
  const weightDelta = delta ? delta.weightKg : undefined;

  const hpDeltaFmt = makeDelta(hpDelta, 1, true);
  const tqDeltaFmt = makeDelta(tqDelta, 1, true);
  const topDeltaFmt = makeDelta(topDelta, 1, true);
  const gripDeltaFmt = makeDelta(gripDelta, 1, true);
  const heatDeltaFmt = makeDelta(heatDelta, 0, true);
  const weightDeltaFmt = makeDelta(weightDelta, 1, false);

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="panel flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl font-black uppercase tracking-wide text-white sm:text-2xl">
              Phòng Dyno <span className="text-cyan-400">({bike.name})</span>
            </h2>
            <span className="chip border-cyan-400/25 text-cyan-300">
              <Activity className="h-3 w-3" />
              Đang canh chỉnh
            </span>
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-zinc-400">
            Canh tỉ số truyền, hòa khí và áp suất lốp để tối ưu đường cong công suất. Kéo Dyno để nghe động cơ gầm
            vang qua từng cấp số và xem đỉnh HP / Nm thực tế.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden text-right sm:block">
            <div className="mono-num text-2xl font-black leading-none text-orange-400 text-glow-orange">
              {currentBuild.maxHp.toFixed(1)}
              <span className="ml-1 text-xs font-bold text-orange-300/80">HP</span>
            </div>
            <div className="mono-num mt-1 text-xs font-bold text-cyan-300">
              {currentBuild.maxTorqueNm.toFixed(1)} Nm
            </div>
          </div>
          <button
            type="button"
            onClick={runDyno}
            disabled={running}
            className={`min-w-[150px] ${running ? 'btn-ghost cursor-wait text-cyan-300' : 'btn-cyan'}`}
          >
            {running ? (
              <>
                <Gauge className="h-4 w-4 animate-spin-slow" />
                Đang kéo Dyno...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Chạy Dyno
              </>
            )}
          </button>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        {/* Chart + stats */}
        <div className="space-y-4">
          <section className="panel p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
                <Sigma className="h-4 w-4 text-orange-400" />
                Đường cong công suất &amp; mô-men xoắn
              </h3>
              {running && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-300">
                  <span className="h-1.5 w-1.5 animate-ping rounded-full bg-cyan-400" />
                  LIVE • Cấp số {cursor ? cursor.gearIndex + 1 : 1}
                  {cursor?.speedKmh !== undefined && (
                    <span className="mono-num">• {Math.round(cursor.speedKmh)} km/h</span>
                  )}
                </span>
              )}
              {!running && result && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Đã kéo xong {result.gearCount} cấp số • {result.durationSec.toFixed(1)}s
                </span>
              )}
            </div>
            <DynoChart current={currentBuild} baseline={baselineBuild} cursor={cursor} />
          </section>

          <section className="panel p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
                <Zap className="h-4 w-4 text-orange-400" />
                Thông số sau canh chỉnh
              </h3>
              {result && (
                <span className="text-[11px] font-medium text-zinc-500">
                  Kết quả kéo Dyno:{' '}
                  <span className="mono-num font-bold text-orange-300">{result.maxHp.toFixed(1)} HP</span> •{' '}
                  <span className="mono-num font-bold text-cyan-300">{result.maxTorque.toFixed(1)} Nm</span>
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-5 gap-y-4 lg:grid-cols-3">
              <StatBar
                label="Công suất tối đa"
                value={`${currentBuild.maxHp.toFixed(1)} HP`}
                pct={(currentBuild.maxHp / 42) * 100}
                color="#f97316"
                delta={hpDeltaFmt.text}
                deltaTone={hpDeltaFmt.tone}
                icon={<Zap className="h-3 w-3 text-orange-400" />}
                hint={`Tại ${(currentBuild.hpPeakRpm / 1000).toFixed(1)}k RPM`}
              />
              <StatBar
                label="Mô-men xoắn cực đại"
                value={`${currentBuild.maxTorqueNm.toFixed(1)} Nm`}
                pct={(currentBuild.maxTorqueNm / 30) * 100}
                color="#06b6d4"
                delta={tqDeltaFmt.text}
                deltaTone={tqDeltaFmt.tone}
                icon={<Flame className="h-3 w-3 text-cyan-400" />}
                hint={`Tại ${(currentBuild.torquePeakRpm / 1000).toFixed(1)}k RPM`}
              />
              <StatBar
                label="Tốc độ tối đa (ước tính)"
                value={`${currentBuild.topSpeedEstimateKmh.toFixed(1)} km/h`}
                pct={(currentBuild.topSpeedEstimateKmh / 190) * 100}
                color="#a855f7"
                delta={topDeltaFmt.text}
                deltaTone={topDeltaFmt.tone}
                icon={<Timer className="h-3 w-3 text-violet-400" />}
                hint={`Redline ${currentBuild.redlineRpm.toLocaleString('vi-VN')} RPM`}
              />
              <StatBar
                label="Độ bám đường (khô)"
                value={`${currentBuild.gripEstimatePct.toFixed(1)}%`}
                pct={(currentBuild.gripEstimatePct / 120) * 100}
                color="#22c55e"
                delta={gripDeltaFmt.text}
                deltaTone={gripDeltaFmt.tone}
                icon={<Gauge className="h-3 w-3 text-emerald-400" />}
                hint={`Lốp trước ${owned.tuning.tirePressurePsi} PSI`}
              />
              <StatBar
                label="Ổn định nhiệt"
                value={`${currentBuild.heatStabilityPct.toFixed(0)}%`}
                pct={currentBuild.heatStabilityPct}
                color={
                  currentBuild.heatStabilityPct >= 70
                    ? '#22c55e'
                    : currentBuild.heatStabilityPct >= 45
                      ? '#eab308'
                      : '#ef4444'
                }
                delta={heatDeltaFmt.text}
                deltaTone={heatDeltaFmt.tone}
                icon={<HeartPulse className="h-3 w-3 text-emerald-400" />}
                hint={`Quá nhiệt ở ${OVERHEAT_THRESHOLD}°C`}
              />
              <StatBar
                label="Trọng lượng"
                value={`${currentBuild.weightKg.toFixed(1)} kg`}
                pct={Math.max(4, 100 - ((currentBuild.weightKg - 70) / 60) * 100)}
                color="#38bdf8"
                delta={weightDeltaFmt.text}
                deltaTone={weightDeltaFmt.tone}
                icon={<Weight className="h-3 w-3 text-sky-400" />}
                hint={`Sang số ${Math.round(currentBuild.shiftTime * 1000)} ms • NOS ×${currentBuild.nitroBottles}`}
              />
            </div>
          </section>
        </div>

        {/* Tuning */}
        <section className="panel h-fit p-4">
          <TuningSliders tuning={owned.tuning} disabled={running} />
        </section>
      </div>
    </div>
  );
}
