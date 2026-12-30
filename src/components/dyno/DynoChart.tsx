import { useMemo } from 'react';
import type { BuildStats } from '../../types/bike';
import { dynoPointAt, sampleDynoCurve, type DynoPoint } from '../../game/dyno';

export interface DynoCursor {
  rpm: number;
  gearIndex: number;
  speedKmh?: number;
}

interface DynoChartProps {
  current: BuildStats;
  baseline: BuildStats | null;
  cursor?: DynoCursor | null;
}

const W = 680;
const H = 340;
const PAD = { left: 48, right: 52, top: 22, bottom: 38 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const exp = Math.floor(Math.log10(value));
  const base = Math.pow(10, exp);
  const n = value / base;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * base;
}

function pathFromPoints(
  points: Array<{ x: number; y: number }>,
): string {
  if (points.length === 0) return '';
  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 1; i < points.length; i += 1) {
    d += ` L ${points[i].x.toFixed(2)} ${points[i].y.toFixed(2)}`;
  }
  return d;
}

function valueAtRpm(stats: BuildStats, rpm: number): { hp: number; torque: number } {
  const p = dynoPointAt(stats, Math.max(stats.idleRpm, Math.min(stats.redlineRpm, rpm)));
  return { hp: p.hp, torque: p.torque };
}

export function DynoChart({ current, baseline, cursor = null }: DynoChartProps) {
  const chart = useMemo(() => {
    const maxRpm = niceCeil(
      Math.max(current.maxGaugeRpm, baseline ? baseline.redlineRpm * 1.06 : 0, 4000),
    );
    const curPoints: DynoPoint[] = sampleDynoCurve(current, 90);
    const basePoints: DynoPoint[] = baseline ? sampleDynoCurve(baseline, 90) : [];

    const maxHp = niceCeil(
      Math.max(
        current.maxHp,
        baseline ? baseline.maxHp : 0,
        1,
      ) * 1.12,
    );
    const maxTorque = niceCeil(
      Math.max(
        current.maxTorqueNm,
        baseline ? baseline.maxTorqueNm : 0,
        1,
      ) * 1.12,
    );

    const x = (rpm: number) => PAD.left + (rpm / maxRpm) * PLOT_W;
    const yHp = (hp: number) => PAD.top + PLOT_H - (hp / maxHp) * PLOT_H;
    const yTq = (tq: number) => PAD.top + PLOT_H - (tq / maxTorque) * PLOT_H;

    const hpPath = pathFromPoints(curPoints.map((p) => ({ x: x(p.rpm), y: yHp(p.hp) })));
    const tqPath = pathFromPoints(curPoints.map((p) => ({ x: x(p.rpm), y: yTq(p.torque) })));
    const baseHpPath = pathFromPoints(basePoints.map((p) => ({ x: x(p.rpm), y: yHp(p.hp) })));
    const baseTqPath = pathFromPoints(basePoints.map((p) => ({ x: x(p.rpm), y: yTq(p.torque) })));

    return { maxRpm, maxHp, maxTorque, x, yHp, yTq, curPoints, hpPath, tqPath, baseHpPath, baseTqPath };
  }, [current, baseline]);

  const { maxRpm, maxHp, maxTorque, x, yHp, yTq } = chart;

  // Axis ticks
  const rpmStep = maxRpm > 14000 ? 2000 : maxRpm > 9000 ? 1500 : 1000;
  const rpmTicks: number[] = [];
  for (let r = 0; r <= maxRpm + 1; r += rpmStep) rpmTicks.push(r);

  const hpTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxHp);
  const tqTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxTorque);

  const cursorData = cursor
    ? (() => {
        const rpm = Math.max(0, Math.min(maxRpm, cursor.rpm));
        const v = valueAtRpm(current, rpm);
        return { cx: x(rpm), hpY: yHp(v.hp), tqY: yTq(v.torque), hp: v.hp, torque: v.torque };
      })()
    : null;

  const redlineX = x(Math.min(maxRpm, current.redlineRpm));

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label="Biểu đồ công suất và mô-men xoắn theo vòng tua"
      >
        <defs>
          <linearGradient id="dynoHpFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f97316" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="dynoTqFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
          </linearGradient>
          <filter id="dynoGlowOrange" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="dynoGlowCyan" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* plot background */}
        <rect
          x={PAD.left}
          y={PAD.top}
          width={PLOT_W}
          height={PLOT_H}
          rx={10}
          fill="#08080b"
          stroke="rgba(255,255,255,0.07)"
        />

        {/* redline zone */}
        {redlineX < PAD.left + PLOT_W && (
          <rect
            x={redlineX}
            y={PAD.top + 1}
            width={Math.max(0, PAD.left + PLOT_W - redlineX - 1)}
            height={PLOT_H - 2}
            fill="rgba(239,68,68,0.08)"
          />
        )}

        {/* horizontal grid + left HP labels */}
        {hpTicks.map((v, i) => {
          const yy = yHp(v);
          return (
            <g key={`hp-${i}`}>
              <line
                x1={PAD.left}
                x2={PAD.left + PLOT_W}
                y1={yy}
                y2={yy}
                stroke="rgba(255,255,255,0.055)"
                strokeDasharray={i === 0 ? undefined : '3 5'}
              />
              <text x={PAD.left - 8} y={yy + 3.5} textAnchor="end" fontSize="10" fill="#fb923c" fontWeight="700">
                {v.toFixed(v >= 10 ? 0 : 1)}
              </text>
              <text
                x={PAD.left + PLOT_W + 8}
                y={yy + 3.5}
                textAnchor="start"
                fontSize="10"
                fill="#22d3ee"
                fontWeight="700"
              >
                {tqTicks[i].toFixed(tqTicks[i] >= 10 ? 0 : 1)}
              </text>
            </g>
          );
        })}

        {/* vertical grid + RPM labels */}
        {rpmTicks.map((r) => {
          const xx = x(r);
          return (
            <g key={`rpm-${r}`}>
              <line
                x1={xx}
                x2={xx}
                y1={PAD.top}
                y2={PAD.top + PLOT_H}
                stroke="rgba(255,255,255,0.04)"
              />
              <text x={xx} y={H - 16} textAnchor="middle" fontSize="10" fill="#71717a" fontWeight="600">
                {(r / 1000).toFixed(r % 1000 === 0 ? 0 : 1)}k
              </text>
            </g>
          );
        })}

        {/* axis titles */}
        <text x={PAD.left - 8} y={PAD.top - 8} textAnchor="end" fontSize="9" fill="#fb923c" fontWeight="800" letterSpacing="0.08em">
          HP
        </text>
        <text x={PAD.left + PLOT_W + 8} y={PAD.top - 8} textAnchor="start" fontSize="9" fill="#22d3ee" fontWeight="800" letterSpacing="0.08em">
          Nm
        </text>
        <text x={PAD.left + PLOT_W / 2} y={H - 3} textAnchor="middle" fontSize="9" fill="#52525b" fontWeight="700" letterSpacing="0.12em">
          VÒNG TUA (RPM)
        </text>

        {/* redline line */}
        <line
          x1={redlineX}
          x2={redlineX}
          y1={PAD.top}
          y2={PAD.top + PLOT_H}
          stroke="#ef4444"
          strokeOpacity="0.7"
          strokeDasharray="4 4"
          strokeWidth="1.2"
        />
        <text
          x={Math.min(redlineX + 4, PAD.left + PLOT_W - 4)}
          y={PAD.top + 12}
          textAnchor={redlineX > PAD.left + PLOT_W - 70 ? 'end' : 'start'}
          fontSize="9"
          fill="#f87171"
          fontWeight="800"
        >
          REDLINE {(current.redlineRpm / 1000).toFixed(1)}k
        </text>

        {/* baseline (dashed) */}
        {baseline && (
          <>
            <path d={chart.baseTqPath} fill="none" stroke="#67e8f9" strokeOpacity="0.5" strokeWidth="1.6" strokeDasharray="6 5" />
            <path d={chart.baseHpPath} fill="none" stroke="#fdba74" strokeOpacity="0.55" strokeWidth="1.6" strokeDasharray="6 5" />
          </>
        )}

        {/* fills */}
        <path
          d={`${chart.hpPath} L ${x(current.redlineRpm)} ${PAD.top + PLOT_H} L ${x(current.idleRpm)} ${PAD.top + PLOT_H} Z`}
          fill="url(#dynoHpFill)"
        />
        <path
          d={`${chart.tqPath} L ${x(current.redlineRpm)} ${PAD.top + PLOT_H} L ${x(current.idleRpm)} ${PAD.top + PLOT_H} Z`}
          fill="url(#dynoTqFill)"
        />

        {/* current curves */}
        <path
          d={chart.tqPath}
          fill="none"
          stroke="#06b6d4"
          strokeWidth="2.6"
          strokeLinejoin="round"
          strokeLinecap="round"
          filter="url(#dynoGlowCyan)"
        />
        <path
          d={chart.hpPath}
          fill="none"
          stroke="#f97316"
          strokeWidth="2.8"
          strokeLinejoin="round"
          strokeLinecap="round"
          filter="url(#dynoGlowOrange)"
        />

        {/* peak markers */}
        {(() => {
          const hpPeak = valueAtRpm(current, current.hpPeakRpm);
          const tqPeak = valueAtRpm(current, current.torquePeakRpm);
          const hx = x(current.hpPeakRpm);
          const hy = yHp(hpPeak.hp);
          const tx = x(current.torquePeakRpm);
          const ty = yTq(tqPeak.torque);
          return (
            <g>
              <circle cx={hx} cy={hy} r="4.5" fill="#f97316" stroke="#09090b" strokeWidth="1.5" />
              <text
                x={hx + (hx > PAD.left + PLOT_W - 80 ? -8 : 8)}
                y={Math.max(PAD.top + 14, hy - 8)}
                textAnchor={hx > PAD.left + PLOT_W - 80 ? 'end' : 'start'}
                fontSize="10.5"
                fontWeight="800"
                fill="#fdba74"
              >
                {hpPeak.hp.toFixed(1)} HP @ {(current.hpPeakRpm / 1000).toFixed(1)}k
              </text>
              <circle cx={tx} cy={ty} r="4.5" fill="#06b6d4" stroke="#09090b" strokeWidth="1.5" />
              <text
                x={tx + (tx > PAD.left + PLOT_W - 80 ? -8 : 8)}
                y={Math.min(PAD.top + PLOT_H - 10, ty + 18)}
                textAnchor={tx > PAD.left + PLOT_W - 80 ? 'end' : 'start'}
                fontSize="10.5"
                fontWeight="800"
                fill="#67e8f9"
              >
                {tqPeak.torque.toFixed(1)} Nm @ {(current.torquePeakRpm / 1000).toFixed(1)}k
              </text>
            </g>
          );
        })()}

        {/* live cursor during dyno pull */}
        {cursorData && (
          <g>
            <line
              x1={cursorData.cx}
              x2={cursorData.cx}
              y1={PAD.top}
              y2={PAD.top + PLOT_H}
              stroke="#ffffff"
              strokeOpacity="0.7"
              strokeWidth="1.2"
            />
            <circle cx={cursorData.cx} cy={cursorData.tqY} r="5" fill="#22d3ee" stroke="#09090b" strokeWidth="2" />
            <circle cx={cursorData.cx} cy={cursorData.hpY} r="5.5" fill="#fb923c" stroke="#09090b" strokeWidth="2" />
            <g transform={`translate(${Math.min(cursorData.cx + 10, PAD.left + PLOT_W - 108)}, ${PAD.top + 10})`}>
              <rect width="102" height="34" rx="7" fill="rgba(9,9,11,0.9)" stroke="rgba(255,255,255,0.14)" />
              <text x="8" y="14" fontSize="9.5" fontWeight="800" fill="#fdba74">
                {cursorData.hp.toFixed(1)} HP
              </text>
              <text x="8" y="27" fontSize="9.5" fontWeight="800" fill="#67e8f9">
                {cursorData.torque.toFixed(1)} Nm
              </text>
            </g>
          </g>
        )}
      </svg>

      {/* Legend */}
      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[11px] font-semibold text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[3px] w-5 rounded-full bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.8)]" />
          Công suất (HP)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-[3px] w-5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.8)]" />
          Mô-men xoắn (Nm)
        </span>
        {baseline && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0 w-5 border-t-2 border-dashed border-zinc-400" />
            Cấu hình trước (nét đứt)
          </span>
        )}
      </div>
    </div>
  );
}
