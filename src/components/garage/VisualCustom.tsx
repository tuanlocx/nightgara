import type { ReactNode } from 'react';
import { Check, Palette, RotateCcw, Sparkles } from 'lucide-react';
import type { DecalStyle, ExhaustStyle, OwnedBike, RimStyle, VisualConfig } from '../../types/bike';
import type { BikeModel } from '../../types/bike';
import { useGameStore } from '../../store/useGameStore';

const BODY_COLORS = [
  '#ef4444',
  '#f97316',
  '#facc15',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#f8fafc',
  '#94a3b8',
  '#1e293b',
  '#0f172a',
];

const ACCENT_COLORS = [
  '#f8fafc',
  '#facc15',
  '#f97316',
  '#ef4444',
  '#22d3ee',
  '#22c55e',
  '#a855f7',
  '#f472b6',
  '#94a3b8',
  '#18181b',
];

const UNDERGLOW_COLORS: Array<{ value: string | null; label: string }> = [
  { value: null, label: 'Tắt' },
  { value: '#f97316', label: 'Cam' },
  { value: '#06b6d4', label: 'Xanh cyan' },
  { value: '#ec4899', label: 'Hồng' },
  { value: '#a855f7', label: 'Tím' },
  { value: '#22c55e', label: 'Lục' },
  { value: '#ef4444', label: 'Đỏ' },
];

const RIM_OPTIONS: Array<{ value: RimStyle; label: string; hint: string }> = [
  { value: 'spoke', label: 'Nan hoa', hint: 'Cổ điển, nhẹ' },
  { value: '5spoke', label: '5 cánh', hint: 'Thể thao' },
  { value: 'racing', label: 'Racing', hint: 'Đua chuyên nghiệp' },
];

const EXHAUST_OPTIONS: Array<{ value: ExhaustStyle; label: string; hint: string }> = [
  { value: 'classic', label: 'Pô tròn', hint: 'Âm trầm ấm' },
  { value: 'round', label: 'Pô loa', hint: 'Tiếng gọn, sáng' },
  { value: 'trioval', label: 'Tri-oval', hint: 'Âm rát, vang' },
  { value: 'titanium', label: 'Titanium', hint: 'Carbon, gắt nhất' },
];

const DECAL_OPTIONS: Array<{ value: DecalStyle; label: string; hint: string }> = [
  { value: 'none', label: 'Trơn', hint: 'Không decal' },
  { value: 'stripe', label: 'Sọc đua', hint: 'Sọc thể thao' },
  { value: 'flame', label: 'Lửa', hint: 'Họa tiết ngọn lửa' },
  { value: 'cyber', label: 'Cyber', hint: 'Neon tương lai' },
];

interface VisualCustomProps {
  bike: BikeModel;
  owned: OwnedBike;
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h4 className="mb-2 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">{children}</h4>
  );
}

export function VisualCustom({ bike, owned }: VisualCustomProps) {
  const updateVisual = useGameStore((state) => state.updateVisual);
  const visual = owned.visual;

  const set = (patch: Partial<VisualConfig>) => updateVisual(patch);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-zinc-100">
          <Palette className="h-4 w-4 text-pink-400" />
          Xưởng sơn &amp; tem xe {bike.name}
        </div>
        <button
          type="button"
          onClick={() => updateVisual({ ...bike.defaultVisual })}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-semibold text-zinc-300 transition hover:border-white/25 hover:bg-white/[0.08]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Về màu gốc
        </button>
      </div>

      {/* Body color */}
      <div>
        <SectionTitle>Màu áo chính</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {BODY_COLORS.map((color) => {
            const active = visual.bodyColor.toLowerCase() === color.toLowerCase();
            return (
              <button
                key={color}
                type="button"
                onClick={() => set({ bodyColor: color })}
                className={`relative h-9 w-9 rounded-xl border-2 transition-transform active:scale-90 ${
                  active
                    ? 'scale-110 border-white shadow-[0_0_14px_rgba(255,255,255,0.45)]'
                    : 'border-white/15 hover:border-white/50'
                }`}
                style={{ backgroundColor: color }}
                aria-label={`Màu áo ${color}`}
                aria-pressed={active}
              >
                {active && (
                  <Check
                    className="absolute inset-0 m-auto h-4 w-4"
                    style={{ color: color === '#f8fafc' || color === '#facc15' ? '#09090b' : '#fff' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Accent color */}
      <div>
        <SectionTitle>Màu tem &amp; chi tiết</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {ACCENT_COLORS.map((color) => {
            const active = visual.accentColor.toLowerCase() === color.toLowerCase();
            return (
              <button
                key={color}
                type="button"
                onClick={() => set({ accentColor: color })}
                className={`relative h-8 w-8 rounded-lg border-2 transition-transform active:scale-90 ${
                  active
                    ? 'scale-110 border-orange-400 shadow-[0_0_12px_rgba(249,115,22,0.6)]'
                    : 'border-white/15 hover:border-white/50'
                }`}
                style={{ backgroundColor: color }}
                aria-label={`Màu tem ${color}`}
                aria-pressed={active}
              >
                {active && (
                  <Check
                    className="absolute inset-0 m-auto h-3.5 w-3.5"
                    style={{ color: color === '#f8fafc' || color === '#facc15' ? '#09090b' : '#fff' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Rims */}
      <div>
        <SectionTitle>Mâm xe</SectionTitle>
        <div className="grid grid-cols-3 gap-2">
          {RIM_OPTIONS.map((opt) => {
            const active = visual.rimStyle === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => set({ rimStyle: opt.value })}
                className={`rounded-xl border px-3 py-2 text-left transition active:scale-[0.97] ${
                  active
                    ? 'border-cyan-400/60 bg-cyan-500/10 shadow-[0_0_16px_-6px_rgba(6,182,212,0.7)]'
                    : 'border-white/[0.07] bg-white/[0.025] hover:border-white/20'
                }`}
              >
                <div className={`text-xs font-bold ${active ? 'text-cyan-200' : 'text-zinc-200'}`}>{opt.label}</div>
                <div className="mt-0.5 text-[10px] text-zinc-500">{opt.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Exhaust */}
      <div>
        <SectionTitle>Kiểu pô (ảnh hưởng âm thanh động cơ)</SectionTitle>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {EXHAUST_OPTIONS.map((opt) => {
            const active = visual.exhaustStyle === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => set({ exhaustStyle: opt.value })}
                className={`rounded-xl border px-3 py-2 text-left transition active:scale-[0.97] ${
                  active
                    ? 'border-orange-400/60 bg-orange-500/10 shadow-[0_0_16px_-6px_rgba(249,115,22,0.7)]'
                    : 'border-white/[0.07] bg-white/[0.025] hover:border-white/20'
                }`}
              >
                <div className={`text-xs font-bold ${active ? 'text-orange-200' : 'text-zinc-200'}`}>{opt.label}</div>
                <div className="mt-0.5 text-[10px] text-zinc-500">{opt.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Decals */}
      <div>
        <SectionTitle>Tem xe (Decal)</SectionTitle>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {DECAL_OPTIONS.map((opt) => {
            const active = visual.decalStyle === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => set({ decalStyle: opt.value })}
                className={`rounded-xl border px-3 py-2 text-left transition active:scale-[0.97] ${
                  active
                    ? 'border-pink-400/60 bg-pink-500/10 shadow-[0_0_16px_-6px_rgba(236,72,153,0.7)]'
                    : 'border-white/[0.07] bg-white/[0.025] hover:border-white/20'
                }`}
              >
                <div className={`text-xs font-bold ${active ? 'text-pink-200' : 'text-zinc-200'}`}>{opt.label}</div>
                <div className="mt-0.5 text-[10px] text-zinc-500">{opt.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Underglow */}
      <div>
        <SectionTitle>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-fuchsia-400" />
            Đèn LED gầm (Underglow)
          </span>
        </SectionTitle>
        <div className="flex flex-wrap gap-2">
          {UNDERGLOW_COLORS.map((opt) => {
            const active = visual.underglowColor === opt.value;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => set({ underglowColor: opt.value })}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition active:scale-95 ${
                  active
                    ? 'border-white/70 bg-white/10 text-white shadow-[0_0_14px_rgba(255,255,255,0.25)]'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/25 hover:text-zinc-200'
                }`}
              >
                {opt.value ? (
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{
                      backgroundColor: opt.value,
                      boxShadow: active ? `0 0 8px ${opt.value}` : 'none',
                    }}
                  />
                ) : (
                  <span className="h-2.5 w-2.5 rounded-full border border-zinc-600" />
                )}
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-zinc-500">
        Ngoại hình chỉ mang tính thẩm mỹ — trừ kiểu pô quyết định âm sắc động cơ và đèn gầm giúp chiếc xe nổi bật
        hơn trên đường đua đêm.
      </p>
    </div>
  );
}
