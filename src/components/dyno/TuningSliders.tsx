import type { CSSProperties } from 'react';
import {
  Check,
  Flame,
  Gauge,
  RotateCcw,
  Settings2,
  Snowflake,
  Wind,
  Zap,
} from 'lucide-react';
import type { TuningConfig } from '../../types/bike';
import {
  DEFAULT_TUNING,
  TIRE_PRESSURE_MAX,
  TIRE_PRESSURE_MIN,
  isDefaultTuning,
  tuningEquals,
} from '../../data/bikes';
import { useGameStore } from '../../store/useGameStore';

interface TuningSlidersProps {
  tuning: TuningConfig;
  /** Disables slider updates while a dyno pull is animating. */
  disabled?: boolean;
}

type ToneKey = 'orange' | 'cyan' | 'amber' | 'violet' | 'rose' | 'emerald';

const TONE_STYLES: Record<
  ToneKey,
  { iconBox: string; value: string; accent: string; min: string; max: string; glow: string }
> = {
  orange: {
    iconBox: 'bg-orange-500/15 text-orange-400',
    value: 'text-orange-300',
    accent: '#f97316',
    min: 'text-orange-400/80',
    max: 'text-cyan-400/80',
    glow: 'hover:border-orange-400/25',
  },
  cyan: {
    iconBox: 'bg-cyan-500/15 text-cyan-400',
    value: 'text-cyan-300',
    accent: '#06b6d4',
    min: 'text-cyan-400/80',
    max: 'text-red-400/80',
    glow: 'hover:border-cyan-400/25',
  },
  amber: {
    iconBox: 'bg-amber-500/15 text-amber-400',
    value: 'text-amber-300',
    accent: '#f59e0b',
    min: 'text-sky-400/80',
    max: 'text-red-400/80',
    glow: 'hover:border-amber-400/25',
  },
  violet: {
    iconBox: 'bg-violet-500/15 text-violet-400',
    value: 'text-violet-300',
    accent: '#8b5cf6',
    min: 'text-violet-300/80',
    max: 'text-fuchsia-400/80',
    glow: 'hover:border-violet-400/25',
  },
  rose: {
    iconBox: 'bg-rose-500/15 text-rose-400',
    value: 'text-rose-300',
    accent: '#f43f5e',
    min: 'text-rose-400/80',
    max: 'text-emerald-400/80',
    glow: 'hover:border-rose-400/25',
  },
  emerald: {
    iconBox: 'bg-emerald-500/15 text-emerald-400',
    value: 'text-emerald-300',
    accent: '#22c55e',
    min: 'text-emerald-400/80',
    max: 'text-yellow-400/80',
    glow: 'hover:border-emerald-400/25',
  },
};

interface SliderSpec {
  key: keyof TuningConfig;
  label: string;
  sublabel: string;
  icon: typeof Wind;
  tone: ToneKey;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  stateTitle: (value: number) => string;
  hint: (value: number) => string;
  minLabel: string;
  midLabel: string;
  maxLabel: string;
}

function signed(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}`;
}

function stage<T>(value: number, cuts: [number, number, number, number], labels: [string, string, string, string, string]): T {
  if (value < cuts[0]) return labels[0] as T;
  if (value < cuts[1]) return labels[1] as T;
  if (value <= cuts[2]) return labels[2] as T;
  if (value <= cuts[3]) return labels[3] as T;
  return labels[4] as T;
}

const SLIDERS: SliderSpec[] = [
  {
    key: 'gearRatioOffset',
    label: 'Tỉ số truyền',
    sublabel: 'Nhông sên dĩa',
    icon: Wind,
    tone: 'orange',
    min: -1,
    max: 1,
    step: 0.05,
    format: signed,
    stateTitle: (v) =>
      stage(v, [-0.5, -0.15, 0.15, 0.5], [
        'Đề-pa cực bốc',
        'Thiên đề-pa',
        'Cân bằng',
        'Thiên hậu tốc',
        'Hậu tốc cực đại',
      ]),
    hint: (v) =>
      v < -0.15
        ? 'Nhông trước nhỏ / dĩa sau lớn: bứt tốc tức thì nhưng hụt tốc độ cuối.'
        : v > 0.15
          ? 'Nhông trước lớn / dĩa sau nhỏ: tốc độ cuối cao nhưng đề-pa ì hơn.'
          : 'Tỉ số truyền nguyên bản — cân bằng giữa đề-pa và hậu tốc.',
    minLabel: '−1.0 Đề-pa bốc',
    midLabel: '0 Cân bằng',
    maxLabel: '+1.0 Hậu tốc',
  },
  {
    key: 'afrOffset',
    label: 'Hòa khí (AFR)',
    sublabel: 'Xăng · Gió',
    icon: Snowflake,
    tone: 'cyan',
    min: -1,
    max: 1,
    step: 0.05,
    format: signed,
    stateTitle: (v) =>
      stage(v, [-0.5, -0.15, 0.15, 0.5], [
        'Xăng dư nhiều',
        'Hơi dư xăng',
        'Hòa khí chuẩn',
        'Hơi thiếu xăng',
        'Thiếu xăng cực đoan',
      ]),
    hint: (v) =>
      v < -0.15
        ? 'Máy mát hơn, bền hơn nhưng lực kéo giảm nhẹ ở ga lớn.'
        : v > 0.15
          ? 'Lực kéo tăng nhưng nhiệt độ máy leo nhanh — dễ quá nhiệt trên đường dài.'
          : 'Tỉ lệ vàng 14.7:1 — tối ưu công suất và nhiệt độ theo khuyến cáo nhà sản xuất.',
    minLabel: '−1.0 Dư xăng (mát)',
    midLabel: '0 Chuẩn',
    maxLabel: '+1.0 Thiếu xăng (nóng)',
  },
  {
    key: 'ignitionTiming',
    label: 'Góc đánh lửa',
    sublabel: 'Ignition timing',
    icon: Flame,
    tone: 'amber',
    min: -1,
    max: 1,
    step: 0.05,
    format: signed,
    stateTitle: (v) =>
      stage(v, [-0.5, -0.15, 0.15, 0.5], [
        'Trễ lửa nhiều',
        'Trễ lửa nhẹ',
        'Góc lửa chuẩn',
        'Sớm lửa vừa',
        'Sớm lửa cực đoan',
      ]),
    hint: (v) =>
      v < -0.15
        ? 'Đánh lửa muộn: máy mát, bền hơn, đổi lại ga đầu hơi đuối.'
        : v > 0.15
          ? 'Đánh lửa sớm: bốc ga đầu–trung nhưng sinh nhiệt lớn, dễ knock ở tua cao.'
          : 'Góc đánh lửa nhà sản xuất — cân bằng giữa độ bốc và độ bền nhiệt.',
    minLabel: '−1.0 Trễ lửa (mát)',
    midLabel: '0 Chuẩn',
    maxLabel: '+1.0 Sớm lửa (bốc, nóng)',
  },
  {
    key: 'camTimingOffset',
    label: 'Canh cam',
    sublabel: 'Cam timing',
    icon: Settings2,
    tone: 'violet',
    min: -1,
    max: 1,
    step: 0.05,
    format: signed,
    stateTitle: (v) =>
      stage(v, [-0.5, -0.15, 0.15, 0.5], [
        'Cam đề-pa cực gắt',
        'Cam thiên đề-pa',
        'Cam nguyên bản',
        'Cam thiên hậu tốc',
        'Cam hậu tốc cực đoan',
      ]),
    hint: (v) =>
      v < -0.15
        ? 'Đỉnh mô-men dời về vòng tua thấp: kéo khỏe chặng ngắn, hụt hơi cuối.'
        : v > 0.15
          ? 'Đỉnh mô-men dời lên vòng tua cao: lợi thế đường dài, hao hụt ga đầu.'
          : 'Canh cam nguyên bản — đường cong mô-men cân đối trên toàn dải tua.',
    minLabel: '−1.0 Đỉnh tua thấp',
    midLabel: '0 Zin',
    maxLabel: '+1.0 Đỉnh tua cao',
  },
  {
    key: 'clutchEngagement',
    label: 'Độ bám nồi',
    sublabel: 'Nhả côn · Bắt nồi',
    icon: Zap,
    tone: 'rose',
    min: -1,
    max: 1,
    step: 0.05,
    format: signed,
    stateTitle: (v) =>
      stage(v, [-0.5, -0.15, 0.15, 0.5], [
        'Bắt nồi cực gắt',
        'Bắt nồi sớm',
        'Nhả côn chuẩn',
        'Nhả côn trễ',
        'Nhả côn êm tối đa',
      ]),
    hint: (v) =>
      v < -0.15
        ? 'Nồi bám sớm: đề-pa cực gắt, bốc đầu & trượt bánh nhiều hơn — thưởng đề-pa mạnh tay.'
        : v > 0.15
          ? 'Nhả côn trễ: xuất phát êm, ghìm bốc đầu, nhưng mất chút lực bứt ban đầu.'
          : 'Điểm bám nồi tiêu chuẩn — vào đề-pa ổn định, dễ canh vòng tua vàng.',
    minLabel: '−1.0 Bắt sớm (gắt)',
    midLabel: '0 Chuẩn',
    maxLabel: '+1.0 Nhả trễ (êm)',
  },
  {
    key: 'tirePressurePsi',
    label: 'Áp suất lốp',
    sublabel: 'Bơm hơi',
    icon: Gauge,
    tone: 'emerald',
    min: TIRE_PRESSURE_MIN,
    max: TIRE_PRESSURE_MAX,
    step: 1,
    format: (v) => `${Math.round(v)} PSI`,
    stateTitle: (v) =>
      v <= 22 ? 'Mềm — bám đề-pa' : v <= 30 ? 'Tiêu chuẩn' : v <= 34 ? 'Căng — lăn nhẹ' : 'Căng tối đa',
    hint: (v) =>
      v <= 22
        ? 'Diện tích tiếp xúc lớn: bám đường tốt khi xuất phát, hơi ì ở tốc độ cao.'
        : v >= 32
          ? 'Giảm ma sát lăn, lăn nhanh trên đường dài nhưng dễ trượt bánh khi đề-pa.'
          : 'Mức áp suất cân bằng giữa độ bám và ma sát lăn.',
    minLabel: `${TIRE_PRESSURE_MIN} PSI Mềm`,
    midLabel: '27 PSI Chuẩn',
    maxLabel: `${TIRE_PRESSURE_MAX} PSI Căng`,
  },
];

interface TuningPreset {
  id: string;
  label: string;
  note: string;
  tuning: TuningConfig;
}

const PRESETS: TuningPreset[] = [
  {
    id: 'balanced',
    label: 'Cân bằng',
    note: 'Thiết lập zin, an toàn mọi cự ly',
    tuning: { ...DEFAULT_TUNING },
  },
  {
    id: 'drag',
    label: 'Đề-pa 400m',
    note: 'Tỉ số ngắn, cam & lửa sớm, nồi bắt gắt, lốp mềm',
    tuning: {
      gearRatioOffset: -0.6,
      afrOffset: 0.2,
      tirePressurePsi: 22,
      ignitionTiming: 0.3,
      camTimingOffset: -0.6,
      clutchEngagement: -0.35,
    },
  },
  {
    id: 'top',
    label: 'Đường trường',
    note: 'Tỉ số dài, cam hậu tốc, lốp căng, máy mát',
    tuning: {
      gearRatioOffset: 0.5,
      afrOffset: -0.15,
      tirePressurePsi: 32,
      ignitionTiming: -0.15,
      camTimingOffset: 0.55,
      clutchEngagement: 0.25,
    },
  },
];

function SliderStyle(accent: string, pct: number): CSSProperties {
  const clamped = Math.max(0, Math.min(100, pct));
  return {
    '--range-accent': accent,
    '--range-track': `linear-gradient(90deg, ${accent} ${clamped}%, #27272a ${clamped}%)`,
  } as CSSProperties;
}

function rangePct(value: number, min: number, max: number): number {
  return ((value - min) / (max - min)) * 100;
}

export function TuningSliders({ tuning, disabled = false }: TuningSlidersProps) {
  const updateTuning = useGameStore((state) => state.updateTuning);
  const isDefault = isDefaultTuning(tuning);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-zinc-200">
            <Gauge className="h-4 w-4 text-orange-400" />
            Canh chỉnh xe
          </h3>
          <p className="mt-0.5 text-[11px] text-zinc-500">6 thông số canh chỉnh — mỗi thay đổi lưu làm mốc so sánh Dyno.</p>
        </div>
        <button
          type="button"
          disabled={isDefault || disabled}
          onClick={() => updateTuning({ ...DEFAULT_TUNING })}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Về mặc định
        </button>
      </div>

      {/* Quick presets */}
      <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">Thiết lập nhanh</span>
          <span className="text-[10px] text-zinc-600">Chạm để áp dụng</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {PRESETS.map((preset) => {
            const active = tuningEquals(tuning, preset.tuning);
            return (
              <button
                key={preset.id}
                type="button"
                disabled={disabled}
                title={preset.note}
                onClick={() => updateTuning({ ...preset.tuning })}
                className={`group relative flex flex-col items-start gap-0.5 rounded-lg border px-2 py-1.5 text-left transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 ${
                  active
                    ? 'border-cyan-400/50 bg-cyan-500/10 text-cyan-200'
                    : 'border-white/[0.07] bg-night-950/60 text-zinc-300 hover:border-white/20 hover:bg-white/[0.05]'
                }`}
              >
                <span className="flex w-full items-center justify-between gap-1 text-[11px] font-bold leading-tight">
                  {preset.label}
                  {active && <Check className="h-3 w-3 shrink-0 text-cyan-300" />}
                </span>
                <span className="line-clamp-1 text-[9px] leading-tight text-zinc-500">{preset.note}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sliders */}
      <div className="space-y-2.5">
        {SLIDERS.map((spec) => {
          const value = tuning[spec.key];
          const tone = TONE_STYLES[spec.tone];
          const Icon = spec.icon;
          const pct = rangePct(value, spec.min, spec.max);
          const inputId = `tuning-${spec.key}`;
          return (
            <div key={spec.key} className={`panel-tight space-y-2 p-3 transition-colors ${tone.glow}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <label htmlFor={inputId} className="flex cursor-pointer items-center gap-2 text-[13px] font-bold text-zinc-100">
                      <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${tone.iconBox}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      {spec.label}
                    </label>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-600">{spec.sublabel}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">{spec.hint(value)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <div className={`mono-num text-sm font-black ${tone.value}`}>{spec.format(value)}</div>
                  <div className="max-w-[110px] text-[10px] font-semibold uppercase leading-tight tracking-wide text-zinc-500">
                    {spec.stateTitle(value)}
                  </div>
                </div>
              </div>
              <input
                id={inputId}
                type="range"
                min={spec.min}
                max={spec.max}
                step={spec.step}
                value={value}
                disabled={disabled}
                onChange={(e) => updateTuning({ [spec.key]: Number(e.target.value) })}
                className="range-neon disabled:opacity-50"
                style={SliderStyle(tone.accent, pct)}
                aria-label={spec.label}
              />
              <div className="flex justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide text-zinc-600">
                <span className={tone.min}>{spec.minLabel}</span>
                <span className="hidden sm:inline">{spec.midLabel}</span>
                <span className={`${tone.max} text-right`}>{spec.maxLabel}</span>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] leading-relaxed text-zinc-500">
        Mỗi lần thay đổi canh chỉnh, đường cong Dyno cũ sẽ được giữ lại dạng nét đứt để so sánh trực tiếp với cấu hình
        mới. Kết hợp nhiều thông số quá đà có thể khiến máy quá nhiệt hoặc hụt công ở dải tua cao.
      </p>
    </div>
  );
}
