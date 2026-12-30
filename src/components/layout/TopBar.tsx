import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Coins,
  Download,
  Flame,
  RotateCcw,
  Settings,
  ShieldCheck,
  Star,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import { useAudioToggle } from '../../hooks/useAudioToggle';
import { formatMoney, levelInfoFromRep } from '../../utils/format';

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-sm text-zinc-200 transition hover:bg-white/[0.04]"
    >
      <span>{label}</span>
      <span
        className={`relative h-5 w-9 shrink-0 rounded-full border transition-colors ${
          checked ? 'border-orange-400/60 bg-orange-500/80' : 'border-white/10 bg-white/10'
        }`}
      >
        <span
          className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-all ${
            checked ? 'left-[18px]' : 'left-0.5'
          }`}
        />
      </span>
    </button>
  );
}

export function TopBar() {
  const money = useGameStore((state) => state.money);
  const rep = useGameStore((state) => state.rep);
  const wins = useGameStore((state) => state.wins);
  const settings = useGameStore((state) => state.settings);
  const setShowHints = useGameStore((state) => state.setShowHints);
  const setScreenShake = useGameStore((state) => state.setScreenShake);
  const exportSave = useGameStore((state) => state.exportSave);
  const importSave = useGameStore((state) => state.importSave);
  const resetProgress = useGameStore((state) => state.resetProgress);
  const pushToast = useGameStore((state) => state.pushToast);
  const { muted, volume, toggleMuted, setVolume } = useAudioToggle();

  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const level = levelInfoFromRep(rep);

  const handleExportSave = () => {
    try {
      const json = exportSave();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      a.download = `gara-dem-save-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast('Đã xuất file sao lưu dữ liệu (.json)!', 'success');
    } catch {
      pushToast('Không thể xuất file sao lưu.', 'error');
    }
  };

  const handleImportFile = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importSave(reader.result);
      }
    };
    reader.readAsText(file);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setOpen(false);
        setConfirmReset(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setConfirmReset(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="flex items-center justify-between gap-3 py-3">
      {/* Brand */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 via-orange-600 to-red-600 shadow-[0_0_22px_rgba(249,115,22,0.55)]">
          <Flame className="h-6 w-6 text-white" strokeWidth={2.4} />
          <span className="absolute -bottom-1 -right-1 rounded-md bg-night-950 px-1 text-[8px] font-black tracking-widest text-cyan-300 ring-1 ring-cyan-400/40">
            NT
          </span>
        </div>
        <div className="min-w-0">
          <h1 className="font-display text-xl font-black uppercase leading-none tracking-[0.08em] text-white sm:text-2xl">
            GARA <span className="text-orange-500 text-glow-orange">ĐÊM</span>
          </h1>
          <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.34em] text-zinc-500">
            Night Tuners
          </p>
        </div>
      </div>

      {/* Resources & actions */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Money */}
        <div
          className="flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-500/[0.07] px-2.5 py-1.5 sm:px-3"
          title="Số tiền hiện có"
        >
          <Coins className="h-4 w-4 shrink-0 text-amber-400" />
          <span className="mono-num text-sm font-extrabold text-amber-200 sm:text-base">
            {formatMoney(money)}
          </span>
        </div>

        {/* Rep / Level */}
        <div
          className="hidden items-center gap-2 rounded-xl border border-cyan-400/20 bg-cyan-500/[0.06] px-2.5 py-1.5 sm:flex"
          title={`${level.title} — ${level.currentRep}/${level.nextLevelRep} Rep tới cấp ${level.level + 1}`}
        >
          <div className="relative flex h-7 w-7 items-center justify-center">
            <svg viewBox="0 0 32 32" className="absolute inset-0 h-7 w-7 -rotate-90">
              <circle cx="16" cy="16" r="13" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
              <circle
                cx="16"
                cy="16"
                r="13"
                fill="none"
                stroke="#22d3ee"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={`${Math.max(0.02, level.progress) * 81.68} 81.68`}
              />
            </svg>
            <span className="mono-num text-[11px] font-black text-cyan-200">{level.level}</span>
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1 text-xs font-bold text-cyan-100">
              <Star className="h-3 w-3 text-cyan-300" />
              {level.currentRep} Rep
            </div>
            <div className="max-w-[110px] truncate text-[10px] font-medium text-cyan-200/60">
              {level.title}
            </div>
          </div>
        </div>

        {/* Wins */}
        <div
          className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 lg:flex"
          title="Tổng số trận thắng"
        >
          <Trophy className="h-4 w-4 text-orange-400" />
          <span className="mono-num text-sm font-bold text-zinc-200">{wins}</span>
        </div>

        {/* Audio toggle */}
        <button
          type="button"
          onClick={toggleMuted}
          className={`flex h-10 w-10 items-center justify-center rounded-xl border transition active:scale-95 ${
            muted
              ? 'border-red-400/30 bg-red-500/10 text-red-300'
              : 'border-white/10 bg-white/[0.04] text-cyan-300 hover:border-cyan-400/40 hover:bg-cyan-500/10'
          }`}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          title={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
        >
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>

        {/* Settings */}
        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => {
              setOpen((v) => !v);
              setConfirmReset(false);
            }}
            className={`flex h-10 w-10 items-center justify-center rounded-xl border transition active:scale-95 ${
              open
                ? 'border-orange-400/50 bg-orange-500/15 text-orange-300'
                : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:border-white/25 hover:bg-white/[0.08]'
            }`}
            aria-label="Cài đặt"
            aria-expanded={open}
          >
            <Settings className={`h-5 w-5 transition-transform ${open ? 'rotate-45' : ''}`} />
          </button>

          {open && (
            <div className="absolute right-0 top-full z-50 mt-2 w-72 animate-popIn rounded-2xl border border-white/10 bg-night-900/95 p-4 shadow-2xl backdrop-blur-xl">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-200">Cài đặt</h3>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-1 text-zinc-500 transition hover:bg-white/10 hover:text-white"
                  aria-label="Đóng cài đặt"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs text-zinc-300">
                    <span>Âm lượng tổng</span>
                    <span className="mono-num font-bold text-cyan-300">{Math.round(volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="range-neon"
                    aria-label="Âm lượng tổng"
                    style={
                      {
                        '--range-accent': '#06b6d4',
                        '--range-track': `linear-gradient(90deg, #06b6d4 ${volume * 100}%, #27272a ${volume * 100}%)`,
                      } as CSSProperties
                    }
                  />
                </div>

                <div className="space-y-0.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
                  <ToggleSwitch checked={settings.showHints} onChange={setShowHints} label="Hiện gợi ý điều khiển" />
                  <ToggleSwitch
                    checked={settings.screenShake}
                    onChange={setScreenShake}
                    label="Rung màn hình khi tăng tốc"
                  />
                </div>

                <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2">
                  <div className="mb-2 flex items-center gap-2 text-xs text-zinc-400">
                    <Star className="h-3.5 w-3.5 text-cyan-400" />
                    <span>
                      Cấp {level.level} • {level.title}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-cyan-300"
                      style={{ width: `${Math.max(2, level.progress * 100)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-zinc-500">
                    {level.currentRep} / {level.nextLevelRep} Rep tới cấp {level.level + 1}
                  </p>
                </div>

                {/* Save backup & restore */}
                <div className="space-y-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-2.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    Tự động lưu trên thiết bị này
                  </div>
                  <p className="text-[10px] leading-snug text-zinc-400">
                    Xuất file sao lưu để giữ an toàn hoặc chuyển dữ liệu giữa máy tính và điện thoại.
                  </p>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleExportSave}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/25 active:scale-95"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Sao lưu
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/20 active:scale-95"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Khôi phục
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        handleImportFile(file);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>

                <div className="border-t border-white/[0.06] pt-3">
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-500/20 bg-red-500/[0.05] px-3 py-2 text-xs font-semibold text-red-300/90 transition hover:bg-red-500/15"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Xóa toàn bộ tiến trình
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-lg border border-red-500/30 bg-red-500/10 p-2.5">
                      <p className="text-xs leading-snug text-red-200">
                        Xóa hết tiền, xe, phụ tùng, kỷ lục và Ghost? Không thể hoàn tác!
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            resetProgress();
                            setConfirmReset(false);
                            setOpen(false);
                          }}
                          className="flex-1 rounded-lg bg-red-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-400"
                        >
                          Xóa hết
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="flex-1 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:bg-white/10"
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
