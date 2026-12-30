import { useMemo } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudRain,
  Flame,
  Ghost,
  Sun,
  Swords,
  Thermometer,
  Wind,
  Zap,
} from 'lucide-react';
import type { RaceConfig, RaceSnapshot, ShiftFeedback } from '../../types/race';
import { OVERHEAT_THRESHOLD, WHEELIE_DANGER } from '../../game/physics';
import { WEATHER_MAP } from '../../data/tracks';
import { clamp, clamp01 } from '../../utils/math';
import { formatTime } from '../../utils/format';

interface RaceHUDProps {
  snapshot: RaceSnapshot;
  config: RaceConfig;
}

const TONE_TEXT: Record<NonNullable<RaceSnapshot['liveBanner']>['tone'], string> = {
  green: 'border-emerald-400/50 bg-emerald-950/80 text-emerald-200 shadow-[0_0_28px_-6px_rgba(34,197,94,0.7)]',
  orange: 'border-orange-400/50 bg-orange-950/80 text-orange-200 shadow-[0_0_28px_-6px_rgba(249,115,22,0.7)]',
  red: 'border-red-400/50 bg-red-950/80 text-red-200 shadow-[0_0_28px_-6px_rgba(239,68,68,0.75)]',
  cyan: 'border-cyan-400/50 bg-cyan-950/80 text-cyan-200 shadow-[0_0_28px_-6px_rgba(6,182,212,0.7)]',
};

const FEEDBACK_STYLE: Record<ShiftFeedback['kind'], string> = {
  perfect: 'text-emerald-300 text-glow-green',
  good: 'text-cyan-300 text-glow-cyan',
  early: 'text-orange-300 text-glow-orange',
  overrev: 'text-red-300 text-glow-red',
};

const WEATHER_ICON = { dry: Sun, damp: Cloud, rain: CloudRain } as const;

// ── RPM gauge geometry ────────────────────────────────────────────────────────
const G_SIZE = 236;
const G_CX = 118;
const G_CY = 118;
const G_R = 88;
const G_START = 150;
const G_SWEEP = 240;

function polar(r: number, angleDeg: number): { x: number; y: number } {
  const a = (angleDeg * Math.PI) / 180;
  return { x: G_CX + r * Math.cos(a), y: G_CY + r * Math.sin(a) };
}

function arcPath(r: number, startDeg: number, endDeg: number): string {
  if (endDeg <= startDeg) return '';
  const s = polar(r, startDeg);
  const e = polar(r, endDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

function zoneArc(r: number, fromRatio: number, toRatio: number): string {
  const a = G_START + clamp01(fromRatio) * G_SWEEP;
  const b = G_START + clamp01(toRatio) * G_SWEEP;
  return arcPath(r, a, b);
}

function RpmGauge({
  rpm,
  build,
  gearLabel,
  phase,
  tucking,
}: {
  rpm: number;
  build: RaceConfig['playerBuild'];
  gearLabel: string;
  phase: RaceSnapshot['phase'];
  tucking: boolean;
}) {
  const max = build.maxGaugeRpm;
  const ratio = clamp(rpm / max, 0, 1);
  const redlineRatio = build.redlineRpm / max;
  const launchFrom = build.launchMinRpm / max;
  const launchTo = build.launchMaxRpm / max;
  const shiftFrom = build.shiftMinRpm / max;
  const shiftTo = build.shiftMaxRpm / max;

  const needleAngle = G_START + ratio * G_SWEEP;
  const needleEnd = polar(G_R - 16, needleAngle);
  const needleTip = polar(G_R + 2, needleAngle);
  const progressEnd = ratio > 0.004 ? arcPath(G_R, G_START, needleAngle) : '';

  // Colour of the main progress arc based on what zone the needle is in.
  let progressColor = '#f97316';
  if (phase === 'countdown') {
    progressColor = ratio >= launchFrom && ratio <= launchTo ? '#facc15' : '#71717a';
  } else if (ratio >= redlineRatio) {
    progressColor = '#ef4444';
  } else if (ratio >= shiftFrom && ratio <= shiftTo) {
    progressColor = '#22c55e';
  } else if (ratio >= launchFrom && ratio <= launchTo) {
    progressColor = '#facc15';
  }

  // Tick marks every 1000 RPM
  const ticks = useMemo(() => {
    const items: Array<{ x1: number; y1: number; x2: number; y2: number; major: boolean }> = [];
    const step = 1000;
    for (let r = 0; r <= max; r += step) {
      const ang = G_START + (r / max) * G_SWEEP;
      const major = r % 2000 === 0;
      const p1 = polar(G_R + 8, ang);
      const p2 = polar(G_R + (major ? 15 : 12), ang);
      items.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, major });
    }
    return items;
  }, [max]);

  return (
    <svg viewBox={`0 0 ${G_SIZE} ${G_SIZE}`} className="h-full w-full overflow-visible">
      {/* backdrop */}
      <circle cx={G_CX} cy={G_CY} r={G_R + 20} fill="rgba(5,5,7,0.72)" stroke="rgba(255,255,255,0.06)" />
      {/* track */}
      <path d={arcPath(G_R, G_START, G_START + G_SWEEP)} fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="13" strokeLinecap="round" />
      {/* zones */}
      <path d={zoneArc(G_R, launchFrom, launchTo)} fill="none" stroke="#facc15" strokeOpacity="0.55" strokeWidth="13" strokeLinecap="butt" />
      <path d={zoneArc(G_R, shiftFrom, shiftTo)} fill="none" stroke="#22c55e" strokeOpacity="0.6" strokeWidth="13" strokeLinecap="butt" />
      <path d={zoneArc(G_R, redlineRatio, 1)} fill="none" stroke="#ef4444" strokeOpacity="0.75" strokeWidth="13" strokeLinecap="butt" />
      {/* progress */}
      {progressEnd && (
        <path
          d={progressEnd}
          fill="none"
          stroke={progressColor}
          strokeWidth="6"
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 6px ${progressColor})` }}
        />
      )}
      {/* ticks */}
      {ticks.map((t, i) => (
        <line
          key={i}
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          stroke={t.major ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.2)'}
          strokeWidth={t.major ? 2 : 1}
          strokeLinecap="round"
        />
      ))}
      {/* needle */}
      <line
        x1={needleEnd.x}
        y1={needleEnd.y}
        x2={needleTip.x}
        y2={needleTip.y}
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        style={{ filter: 'drop-shadow(0 0 5px rgba(255,255,255,0.9))' }}
      />
      <circle cx={needleTip.x} cy={needleTip.y} r="4" fill={progressColor} stroke="#fff" strokeWidth="1.5" />

      {/* central readouts */}
      <text x={G_CX} y={G_CY + 2} textAnchor="middle" className="mono-num" fontSize="30" fontWeight="900" fill="#ffffff">
        {gearLabel}
      </text>
      <text x={G_CX} y={G_CY + 18} textAnchor="middle" fontSize="9" fontWeight="800" fill="#a1a1aa" letterSpacing="0.18em">
        {gearLabel === 'N' ? 'SỐ' : 'GEAR'}
      </text>
      <text x={G_CX} y={G_CY + 52} textAnchor="middle" className="mono-num" fontSize="17" fontWeight="800" fill={progressColor}>
        {Math.round(rpm).toLocaleString('vi-VN')}
      </text>
      <text x={G_CX} y={G_CY + 64} textAnchor="middle" fontSize="8" fontWeight="700" fill="#71717a" letterSpacing="0.14em">
        RPM
      </text>
      {tucking && (
        <text x={G_CX} y={G_CY - 44} textAnchor="middle" fontSize="9" fontWeight="900" fill="#22d3ee" letterSpacing="0.12em">
          NÚP GIÓ
        </text>
      )}
    </svg>
  );
}

export function RaceHUD({ snapshot, config }: RaceHUDProps) {
  const p = snapshot.player;
  const build = config.playerBuild;
  const weatherInfo = WEATHER_MAP[snapshot.weather];
  const WeatherIcon = WEATHER_ICON[snapshot.weather];

  const isGhostMode = snapshot.mode === 'ghost';
  const opponent = isGhostMode ? snapshot.ghost : snapshot.rival;
  const gapM = opponent ? p.distance - opponent.distance : null;

  const heatRatio = clamp01(p.heat / 100);
  const heatDanger = p.heat >= OVERHEAT_THRESHOLD;
  const heatWarn = p.heat >= OVERHEAT_THRESHOLD - 12 && !heatDanger;
  const heatColor = heatDanger ? '#ef4444' : heatWarn ? '#f97316' : '#22c55e';

  const wheelieDanger = p.wheelieAngle > WHEELIE_DANGER && !p.dnf && snapshot.phase === 'racing';
  const wheelieOver = p.wheelieOverTimer > 0 && !p.dnf;
  const showCountdown = snapshot.phase === 'countdown';
  const showGo = snapshot.phase === 'racing' && snapshot.raceTimeMs < 950;
  const banner = snapshot.liveBanner && snapshot.phase !== 'countdown' ? snapshot.liveBanner : null;
  const feedback = snapshot.phase === 'racing' && snapshot.raceTimeMs < 30000 ? snapshot.feedback : null;

  const nitroTotal = Math.max(1, build.nitroBottles);

  // Progress markers as percentages
  const playerPct = clamp01(p.progress) * 100;
  const rivalPct = snapshot.rival ? clamp01(snapshot.rival.progress) * 100 : null;
  const ghostPct = snapshot.ghost ? clamp01(snapshot.ghost.progress) * 100 : null;

  const displayTime = snapshot.phase === 'countdown' ? 0 : snapshot.raceTimeMs;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none font-sans text-white">
      {/* ── Top strip ─────────────────────────────────────────────────────── */}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-black/75 via-black/35 to-transparent p-2.5 sm:p-4">
        {/* Left: tournament / mode / weather */}
        <div className="flex min-w-0 max-w-[34%] flex-col gap-1.5">
          <div className="flex items-center gap-1.5">
            <span className="truncate rounded-lg border border-white/10 bg-black/55 px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-zinc-100 backdrop-blur-sm sm:text-xs">
              {config.tournamentName} • {config.distance}m
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider backdrop-blur-sm sm:text-[10px] ${
                isGhostMode
                  ? 'border border-cyan-400/40 bg-cyan-950/70 text-cyan-200'
                  : 'border border-orange-400/40 bg-orange-950/70 text-orange-200'
              }`}
            >
              {isGhostMode ? <Ghost className="h-3 w-3" /> : <Swords className="h-3 w-3" />}
              {isGhostMode ? 'Bóng Ma' : 'Đối kháng'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/55 px-1.5 py-0.5 text-[9px] font-bold text-zinc-200 backdrop-blur-sm sm:text-[10px]">
              <WeatherIcon className="h-3 w-3 text-cyan-300" />
              {weatherInfo?.short ?? snapshot.weather}
            </span>
          </div>
        </div>

        {/* Center: timer + progress */}
        <div className="flex w-[36%] max-w-[420px] flex-col items-center gap-1.5">
          <div className="mono-num rounded-xl border border-white/10 bg-black/55 px-3 py-0.5 text-lg font-black leading-tight tracking-wide text-white backdrop-blur-sm sm:text-2xl">
            {formatTime(displayTime)}
          </div>
          <div className="relative h-3 w-full">
            {/* track */}
            <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-white/15" />
            {/* fill behind player */}
            <div
              className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-gradient-to-r from-orange-600 to-orange-400"
              style={{ width: `${playerPct}%` }}
            />
            {/* start/finish ticks */}
            <div className="absolute left-0 top-1/2 h-2.5 w-0.5 -translate-y-1/2 bg-white/50" />
            <div className="absolute right-0 top-1/2 h-2.5 w-0.5 -translate-y-1/2 bg-white/70" />
            {/* ghost marker */}
            {ghostPct !== null && (
              <div
                className="absolute top-1/2 z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[2px] border border-white/80 bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)]"
                style={{ left: `${ghostPct}%` }}
                title="Bóng ma"
              />
            )}
            {/* rival marker */}
            {rivalPct !== null && (
              <div
                className="absolute top-1/2 z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80 shadow-[0_0_8px_rgba(239,68,68,0.9)]"
                style={{ left: `${rivalPct}%`, backgroundColor: config.rival?.color ?? '#ef4444' }}
                title={config.rival?.name}
              />
            )}
            {/* player marker */}
            <div
              className="absolute top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-orange-500 shadow-[0_0_10px_rgba(249,115,22,1)]"
              style={{ left: `${playerPct}%` }}
              title="Bạn"
            />
          </div>
          <div className="flex w-full items-center justify-between text-[9px] font-bold text-zinc-400">
            <span>0m</span>
            {opponent && (
              <span className={isGhostMode ? 'text-cyan-300' : 'text-red-300'}>
                {opponent.name} • {Math.round(opponent.progress * config.distance)}m
              </span>
            )}
            <span>{config.distance}m</span>
          </div>
        </div>

        {/* Right: gap / position */}
        <div className="flex max-w-[30%] min-w-0 flex-col items-end gap-1.5">
          {gapM !== null && opponent && (
            <div
              className={`rounded-xl border px-2.5 py-1 text-right backdrop-blur-sm ${
                gapM >= 0
                  ? 'border-emerald-400/35 bg-emerald-950/65'
                  : 'border-red-400/35 bg-red-950/65'
              }`}
            >
              <div className="text-[8px] font-bold uppercase tracking-[0.16em] text-zinc-400 sm:text-[9px]">
                {isGhostMode ? 'So với Ghost' : `So với ${opponent.name}`}
              </div>
              <div
                className={`mono-num text-sm font-black leading-tight sm:text-base ${
                  gapM >= 0 ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {gapM >= 0 ? '+' : '−'}
                {Math.abs(gapM).toFixed(1)}m
              </div>
            </div>
          )}
          {!isGhostMode && snapshot.rival && (
            <div className="rounded-md border border-white/10 bg-black/50 px-2 py-0.5 text-[9px] font-bold text-zinc-300 backdrop-blur-sm sm:text-[10px]">
              {snapshot.rival.finished
                ? `${snapshot.rival.name} về đích • ${formatTime(snapshot.rival.finishTimeMs)}`
                : snapshot.rival.dnf
                  ? `${snapshot.rival.name} DNF`
                  : `Đối thủ: ${Math.round(snapshot.rival.speedKmh)} km/h`}
            </div>
          )}
          {isGhostMode && snapshot.ghostTimeMs !== null && (
            <div className="mono-num rounded-md border border-cyan-400/25 bg-cyan-950/50 px-2 py-0.5 text-[9px] font-bold text-cyan-200 backdrop-blur-sm sm:text-[10px]">
              Ghost: {formatTime(snapshot.ghostTimeMs)}
            </div>
          )}
        </div>
      </div>

      {/* ── Live event banner ─────────────────────────────────────────────── */}
      {banner && (
        <div className="absolute inset-x-0 top-[86px] flex justify-center px-4 sm:top-[100px]">
          <div
            key={`${banner.timeMs}-${banner.text}`}
            className={`animate-flashBanner rounded-xl border px-4 py-1.5 text-center backdrop-blur-md ${TONE_TEXT[banner.tone]}`}
          >
            <span className="font-display text-lg font-black uppercase tracking-wider sm:text-2xl">{banner.text}</span>
          </div>
        </div>
      )}

      {/* ── Shift feedback ────────────────────────────────────────────────── */}
      {feedback && (
        <div
          key={`${feedback.kind}-${feedback.text}`}
          className="absolute inset-x-0 top-[34%] flex justify-center"
        >
          <span
            className={`animate-popIn font-display text-2xl font-black uppercase tracking-wider sm:text-4xl ${FEEDBACK_STYLE[feedback.kind]}`}
          >
            {feedback.text}
          </span>
        </div>
      )}

      {/* ── Wheelie / overheat warnings ───────────────────────────────────── */}
      <div className="absolute inset-x-0 top-[46%] flex flex-col items-center gap-2">
        {wheelieDanger && (
          <div className="animate-pulseGlow rounded-xl border-2 border-orange-400/70 bg-orange-950/80 px-4 py-1.5 text-center shadow-[0_0_28px_-4px_rgba(249,115,22,0.8)]">
            <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-orange-200 sm:text-base">
              <AlertTriangle className="h-4 w-4" />
              Bốc đầu cao! {Math.round(p.wheelieAngle)}°
            </div>
            <div className="text-[10px] font-semibold text-orange-200/70">Nhả nhẹ ga hoặc sang số để hạ đầu xe</div>
          </div>
        )}
        {wheelieOver && (
          <div className="rounded-lg border border-red-400/60 bg-red-950/85 px-3 py-1 text-xs font-black uppercase tracking-wider text-red-200 animate-pulseGlow">
            Wheelie Over! Mất lái nhẹ
          </div>
        )}
        {heatDanger && !p.dnf && (
          <div className="animate-pulseGlow rounded-xl border-2 border-red-400/70 bg-red-950/85 px-4 py-1.5 text-center shadow-[0_0_28px_-4px_rgba(239,68,68,0.9)]">
            <div className="flex items-center justify-center gap-2 text-sm font-black uppercase tracking-wider text-red-200 sm:text-base">
              <Thermometer className="h-4 w-4" />
              Quá nhiệt! {Math.round(p.heat)}°C
            </div>
            <div className="text-[10px] font-semibold text-red-200/70">Hạ ga hoặc núp gió ngay — nóng quá sẽ lột dên!</div>
          </div>
        )}
        {p.wheelspin && p.wheelspinAmount > 0.3 && !p.dnf && snapshot.phase === 'racing' && (
          <div className="rounded-lg border border-yellow-400/50 bg-yellow-950/75 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-yellow-200">
            Trượt bánh! {Math.round(p.wheelspinAmount * 100)}%
          </div>
        )}
      </div>

      {/* ── Countdown overlay ─────────────────────────────────────────────── */}
      {(showCountdown || showGo) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            {/* Christmas tree */}
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/70 px-5 py-3 backdrop-blur-md">
              {[0, 1, 2].map((i) => {
                const on = snapshot.greenLight ? false : snapshot.lightsOn > i;
                return (
                  <span
                    key={i}
                    className="h-7 w-7 rounded-full border-2 transition-all duration-100 sm:h-9 sm:w-9"
                    style={{
                      borderColor: on ? '#fbbf24' : 'rgba(255,255,255,0.15)',
                      backgroundColor: on ? '#f59e0b' : 'rgba(255,255,255,0.05)',
                      boxShadow: on ? '0 0 22px 4px rgba(245,158,11,0.85)' : 'none',
                    }}
                  />
                );
              })}
              <span className="mx-1 h-8 w-px bg-white/15" />
              <span
                className="h-7 w-7 rounded-full border-2 transition-all duration-100 sm:h-9 sm:w-9"
                style={{
                  borderColor: snapshot.greenLight ? '#4ade80' : 'rgba(255,255,255,0.15)',
                  backgroundColor: snapshot.greenLight ? '#22c55e' : 'rgba(255,255,255,0.05)',
                  boxShadow: snapshot.greenLight ? '0 0 26px 6px rgba(34,197,94,0.9)' : 'none',
                }}
              />
            </div>

            {/* Countdown number / GO */}
            {showCountdown ? (
              <div
                key={snapshot.countdownLabel}
                className="animate-popIn font-display text-[110px] font-black leading-none text-white text-glow-orange sm:text-[150px]"
              >
                {snapshot.countdownLabel}
              </div>
            ) : (
              <div className="animate-popIn font-display text-[96px] font-black leading-none text-emerald-300 text-glow-green sm:text-[140px]">
                GO!
              </div>
            )}

            {/* Launch hint */}
            {showCountdown && (
              <div className="max-w-sm rounded-xl border border-white/10 bg-black/65 px-4 py-2 text-center backdrop-blur-md">
                <div className="text-xs font-bold uppercase tracking-wider text-yellow-300">
                  Giữ ga để kim RPM nằm trong vùng vàng
                </div>
                <div className="mono-num mt-1 text-[11px] text-zinc-300">
                  Vùng đề-pa chuẩn: {(build.launchMinRpm / 1000).toFixed(1)}k – {(build.launchMaxRpm / 1000).toFixed(1)}k RPM
                </div>
                <div className="mt-1 text-[10px] text-zinc-500">
                  Thả ga đúng lúc đèn xanh bật để nhận Perfect Start (+9% lực kéo)
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Bottom HUD strip (lifted above touch controls on small screens) ── */}
      <div
        className={`absolute inset-x-0 bottom-[132px] flex items-end gap-2 p-2.5 sm:p-3 lg:bottom-4 ${
          showCountdown ? 'justify-end' : 'justify-between'
        }`}
      >
        {/* Left cluster: speed + gear + heat + NOS (hidden during the countdown so the
            launch hint stays readable; the RPM gauge on the right is all you need then) */}
        {!showCountdown && (
        <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-white/10 bg-black/60 p-2.5 backdrop-blur-md sm:p-3">
          <div className="flex items-end gap-2.5">
            <div className="leading-none">
              <span className="mono-num text-4xl font-black tracking-tight text-white sm:text-5xl">
                {Math.round(p.speedKmh)}
              </span>
              <span className="ml-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">km/h</span>
              <div className="mt-1 text-[9px] font-bold uppercase tracking-[0.16em] text-zinc-500">
                {config.bike.name}
              </div>
            </div>
            <div className="ml-1 flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl border border-orange-400/40 bg-orange-500/10 sm:h-12 sm:w-12">
              <span className="mono-num text-xl font-black leading-none text-orange-300">{p.gearLabel}</span>
              <span className="text-[7px] font-bold uppercase tracking-widest text-orange-200/60">Số</span>
            </div>
          </div>

          {/* Heat bar */}
          <div className="w-[190px] sm:w-[230px]">
            <div className="mb-1 flex items-center justify-between text-[9px] font-bold uppercase tracking-wider">
              <span className="inline-flex items-center gap-1" style={{ color: heatColor }}>
                <Thermometer className="h-3 w-3" />
                Nhiệt độ máy
              </span>
              <span className={`mono-num ${heatDanger ? 'text-red-300' : heatWarn ? 'text-orange-300' : 'text-zinc-300'}`}>
                {Math.round(p.heat)}°C / {OVERHEAT_THRESHOLD}°C
              </span>
            </div>
            <div className="relative h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-150"
                style={{
                  width: `${heatRatio * 100}%`,
                  background:
                    heatDanger
                      ? 'linear-gradient(90deg,#f97316,#ef4444)'
                      : heatWarn
                        ? 'linear-gradient(90deg,#22c55e,#f97316)'
                        : 'linear-gradient(90deg,#16a34a,#22c55e)',
                  boxShadow: `0 0 10px ${heatColor}`,
                }}
              />
              {/* danger threshold marker */}
              <div
                className="absolute top-0 h-full w-[2px] bg-red-300/90"
                style={{ left: `${(OVERHEAT_THRESHOLD / 100) * 100}%` }}
              />
            </div>
            {p.tucking && (
              <div className="mt-1 inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-cyan-300">
                <Wind className="h-3 w-3" />
                Đang núp gió — giảm cản, mát máy hơn
              </div>
            )}
          </div>

          {/* NOS */}
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-cyan-300">
              <Zap className="h-3 w-3" />
              NOS
            </span>
            <div className="flex items-center gap-1">
              {Array.from({ length: nitroTotal }).map((_, i) => {
                const filled = i < p.nitroBottlesLeft;
                const activeBottle = p.nitroActive && i === p.nitroBottlesLeft;
                return (
                  <span
                    key={i}
                    className={`h-4 w-2.5 rounded-sm border transition-colors ${
                      activeBottle
                        ? 'animate-pulseGlow border-cyan-200 bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.95)]'
                        : filled
                          ? 'border-cyan-300/70 bg-cyan-400/80 shadow-[0_0_6px_rgba(34,211,238,0.6)]'
                          : 'border-white/15 bg-white/[0.04]'
                    }`}
                  />
                );
              })}
            </div>
            {p.nitroActive && p.nitroDuration > 0 && (
              <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-blue-400"
                  style={{ width: `${clamp01(p.nitroRemaining / p.nitroDuration) * 100}%` }}
                />
              </div>
            )}
            {build.nitroBottles === 0 && (
              <span className="text-[9px] font-semibold text-zinc-500">Chưa lắp bình NOS</span>
            )}
            {p.nitroActive && (
              <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-cyan-200 animate-pulseGlow">
                <Flame className="h-3 w-3" />
                Đang phun!
              </span>
            )}
          </div>
        </div>
        )}

        {/* Right cluster: RPM gauge */}
        <div className="hidden h-[188px] w-[188px] shrink-0 sm:block lg:h-[216px] lg:w-[216px]">
          <RpmGauge
            rpm={p.rpm}
            build={build}
            gearLabel={p.gearLabel}
            phase={snapshot.phase}
            tucking={p.tucking}
          />
        </div>

        {/* Compact RPM bar for very small screens */}
        {!showCountdown && (
        <div className="flex flex-col gap-1.5 rounded-2xl border border-white/10 bg-black/60 p-2.5 backdrop-blur-md sm:hidden">
          <div className="flex items-center justify-between gap-2 text-[9px] font-bold uppercase tracking-wider text-zinc-400">
            <span>Vòng tua</span>
            <span className="mono-num text-zinc-100">{Math.round(p.rpm).toLocaleString('vi-VN')}</span>
          </div>
          <div className="relative h-2.5 w-[120px] overflow-hidden rounded-full bg-white/10">
            {/* zone overlays */}
            <div
              className="absolute inset-y-0 bg-yellow-400/40"
              style={{
                left: `${(build.launchMinRpm / build.maxGaugeRpm) * 100}%`,
                width: `${((build.launchMaxRpm - build.launchMinRpm) / build.maxGaugeRpm) * 100}%`,
              }}
            />
            <div
              className="absolute inset-y-0 bg-emerald-400/45"
              style={{
                left: `${(build.shiftMinRpm / build.maxGaugeRpm) * 100}%`,
                width: `${((build.shiftMaxRpm - build.shiftMinRpm) / build.maxGaugeRpm) * 100}%`,
              }}
            />
            <div
              className="absolute inset-y-0 right-0 bg-red-500/60"
              style={{ left: `${(build.redlineRpm / build.maxGaugeRpm) * 100}%` }}
            />
            <div
              className="absolute top-0 h-full w-[3px] -translate-x-1/2 bg-white shadow-[0_0_6px_rgba(255,255,255,0.9)]"
              style={{ left: `${clamp01(p.rpm / build.maxGaugeRpm) * 100}%` }}
            />
          </div>
          <div className="text-center text-[9px] font-semibold text-zinc-500">Vàng: đề-pa • Xanh: sang số</div>
        </div>
        )}
      </div>

      {/* DNF overlay */}
      {p.dnf && snapshot.phase !== 'finished' && (
        <div className="absolute inset-0 flex items-center justify-center bg-red-950/40">
          <div className="rounded-2xl border-2 border-red-400/70 bg-black/80 px-6 py-4 text-center">
            <div className="font-display text-3xl font-black uppercase tracking-wider text-red-300 text-glow-red">
              Lột Dên!
            </div>
            <div className="mt-1 text-xs font-semibold text-red-200/80">Máy quá nhiệt — bạn đã bỏ cuộc đua</div>
          </div>
        </div>
      )}

    </div>
  );
}
