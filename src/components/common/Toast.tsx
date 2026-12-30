import { AlertTriangle, CheckCircle2, Gift, Info, X } from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import type { ToastMessage } from '../../types/game';

const TONE_STYLE: Record<ToastMessage['tone'], string> = {
  info: 'border-cyan-400/30 bg-cyan-950/80 text-cyan-100',
  success: 'border-emerald-400/30 bg-emerald-950/80 text-emerald-100',
  error: 'border-red-400/35 bg-red-950/85 text-red-100',
  reward: 'border-amber-400/35 bg-amber-950/80 text-amber-100',
};

const TONE_ICON: Record<ToastMessage['tone'], string> = {
  info: 'text-cyan-300',
  success: 'text-emerald-300',
  error: 'text-red-300',
  reward: 'text-amber-300',
};

function ToastIcon({ tone }: { tone: ToastMessage['tone'] }) {
  const cls = `mt-0.5 h-4 w-4 shrink-0 ${TONE_ICON[tone]}`;
  if (tone === 'success') return <CheckCircle2 className={cls} />;
  if (tone === 'error') return <AlertTriangle className={cls} />;
  if (tone === 'reward') return <Gift className={cls} />;
  return <Info className={cls} />;
}

export function ToastContainer() {
  const toasts = useGameStore((state) => state.toasts);
  const removeToast = useGameStore((state) => state.removeToast);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[120] flex flex-col items-center gap-2 px-3 sm:inset-x-auto sm:right-5 sm:items-end"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex w-full max-w-sm animate-slideUp items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-2xl backdrop-blur-md ${TONE_STYLE[toast.tone]}`}
          role="status"
        >
          <ToastIcon tone={toast.tone} />
          <p className="min-w-0 flex-1 font-medium leading-snug">{toast.text}</p>
          <button
            type="button"
            onClick={() => removeToast(toast.id)}
            className="rounded-md p-0.5 text-white/50 transition hover:bg-white/10 hover:text-white"
            aria-label="Đóng thông báo"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
