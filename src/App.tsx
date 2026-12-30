import { useAudioToggle } from './hooks/useAudioToggle';
import { useGameStore } from './store/useGameStore';
import { TopBar } from './components/layout/TopBar';
import { WorldBar } from './components/layout/WorldBar';
import { NavTabs } from './components/layout/NavTabs';
import { ToastContainer } from './components/common/Toast';
import { GarageView } from './components/garage/GarageView';
import { DynoView } from './components/dyno/DynoView';
import { RaceLobby } from './components/race/RaceLobby';
import { RaceCanvas } from './components/race/RaceCanvas';
import { MarketView } from './components/market/MarketView';
import { BountyBoard } from './components/bounties/BountyBoard';

function TabContent({ tab }: { tab: ReturnType<typeof useGameStore.getState>['activeTab'] }) {
  switch (tab) {
    case 'garage':
      return <GarageView />;
    case 'dyno':
      return <DynoView />;
    case 'tournaments':
      return <RaceLobby />;
    case 'market':
      return <MarketView />;
    case 'bounties':
      return <BountyBoard />;
    default:
      return <GarageView />;
  }
}

export default function App() {
  // Keeps the Web Audio engine synced with persisted settings & unlocks it on
  // the first user gesture anywhere in the app.
  useAudioToggle();

  const activeTab = useGameStore((state) => state.activeTab);
  const setActiveTab = useGameStore((state) => state.setActiveTab);
  const activeRace = useGameStore((state) => state.activeRace);
  const lastRaceResult = useGameStore((state) => state.lastRaceResult);

  const inRace = Boolean(activeRace || lastRaceResult);

  return (
    <>
      {inRace ? (
        <RaceCanvas />
      ) : (
        <div className="app-backdrop relative min-h-screen">
          <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1440px] flex-col px-3 pb-10 sm:px-5 lg:px-8">
            <TopBar />
            <WorldBar />
            <NavTabs activeTab={activeTab} onChange={setActiveTab} />

            <main className="flex-1">
              <div key={activeTab} className="animate-slideUp">
                <TabContent tab={activeTab} />
              </div>
            </main>

            <footer className="mt-10 flex flex-col items-center gap-1 border-t border-white/[0.05] pt-5 text-center text-[11px] text-zinc-600">
              <p>
                <span className="font-bold uppercase tracking-[0.2em] text-zinc-500">Gara Đêm</span> — Night Tuners •
                Độ xe máy &amp; đua Drag đường phố
              </p>
              <p>Tiến trình được lưu tự động trong trình duyệt. Chúc bạn phá đảo mọi kỷ lục đường đêm!</p>
            </footer>
          </div>
        </div>
      )}

      <ToastContainer />
    </>
  );
}
