import { ClipboardList, Flag, Gauge, Gavel, Wrench } from 'lucide-react';
import type { TabId } from '../../types/game';
import { BOUNTIES } from '../../data/bounties';
import { useGameStore } from '../../store/useGameStore';

interface NavTabsProps {
  activeTab: TabId;
  onChange: (tab: TabId) => void;
}

const TABS: Array<{ id: TabId; label: string; shortLabel: string; icon: typeof Wrench }> = [
  { id: 'garage', label: 'Gara', shortLabel: 'Gara', icon: Wrench },
  { id: 'dyno', label: 'Canh Chỉnh & Dyno', shortLabel: 'Dyno', icon: Gauge },
  { id: 'tournaments', label: 'Giải Đấu', shortLabel: 'Giải Đấu', icon: Flag },
  { id: 'market', label: 'Chợ Đêm & Đấu Giá', shortLabel: 'Đấu Giá', icon: Gavel },
  { id: 'bounties', label: 'Kèo & Nhiệm Vụ', shortLabel: 'Nhiệm Vụ', icon: ClipboardList },
];

export function NavTabs({ activeTab, onChange }: NavTabsProps) {
  const bountyProgress = useGameStore((state) => state.bountyProgress);
  const claimable = BOUNTIES.filter((b) => {
    const progress = bountyProgress[b.id];
    return progress?.completed && !progress.claimed;
  }).length;

  return (
    <nav
      className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-3 sm:mx-0 sm:grid sm:grid-cols-5 sm:px-0"
      aria-label="Điều hướng chính"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            aria-current={active ? 'page' : undefined}
            className={`group relative flex shrink-0 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition-all duration-150 active:scale-[0.98] ${
              active
                ? 'border-orange-500/50 bg-gradient-to-b from-orange-500/20 to-orange-500/[0.06] text-orange-200 shadow-[0_0_22px_-6px_rgba(249,115,22,0.55)]'
                : 'border-white/[0.06] bg-white/[0.025] text-zinc-400 hover:border-white/15 hover:bg-white/[0.05] hover:text-zinc-200'
            }`}
          >
            <Icon
              className={`h-4 w-4 transition-colors ${
                active ? 'text-orange-400' : 'text-zinc-500 group-hover:text-zinc-300'
              }`}
            />
            <span className="hidden sm:inline">{tab.label}</span>
            <span className="sm:hidden">{tab.shortLabel}</span>
            {tab.id === 'bounties' && claimable > 0 && (
              <span className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-orange-500 px-1.5 text-[10px] font-black text-white shadow-glow-orange">
                {claimable}
              </span>
            )}
            {active && (
              <span className="absolute inset-x-5 -bottom-[1px] h-[2px] rounded-full bg-gradient-to-r from-transparent via-orange-400 to-transparent" />
            )}
          </button>
        );
      })}
    </nav>
  );
}
