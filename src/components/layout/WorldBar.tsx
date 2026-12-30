import { useEffect, useState } from 'react';
import {
  Calendar,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  Moon,
  Newspaper,
  SkipForward,
  Sun,
  Sunrise,
  Sunset,
  Sparkles,
} from 'lucide-react';
import { useGameStore } from '../../store/useGameStore';
import {
  getWeekdayName,
  getWeeklyEvent,
  TIME_LABEL,
  WEATHER_LABEL,
  WEATHER_SHORT,
} from '../../systems/worldSystem';
import type { TimeOfDay, WorldWeather } from '../../types/world';

function TimeIcon({ time }: { time: TimeOfDay }) {
  if (time === 'morning') return <Sunrise className="h-3.5 w-3.5 text-amber-300" />;
  if (time === 'afternoon') return <Sun className="h-3.5 w-3.5 text-orange-400" />;
  if (time === 'evening') return <Sunset className="h-3.5 w-3.5 text-pink-400" />;
  return <Moon className="h-3.5 w-3.5 text-cyan-300" />;
}

function WeatherIcon({ weather, className = 'h-3.5 w-3.5' }: { weather: WorldWeather; className?: string }) {
  if (weather === 'storm') return <CloudLightning className={`${className} text-violet-300`} />;
  if (weather === 'rain') return <CloudDrizzle className={`${className} text-sky-300`} />;
  if (weather === 'damp') return <CloudFog className={`${className} text-slate-300`} />;
  return <Sun className={`${className} text-amber-300`} />;
}

export function WorldBar() {
  const world = useGameStore((state) => state.world);
  const advanceTimeOfDay = useGameStore((state) => state.advanceTimeOfDay);
  const restOvernight = useGameStore((state) => state.restOvernight);

  const [newsIdx, setNewsIdx] = useState(0);
  const newsList = world.marketNews;

  useEffect(() => {
    setNewsIdx(0);
  }, [world.day]);

  useEffect(() => {
    if (newsList.length <= 1) return;
    const id = window.setInterval(() => {
      setNewsIdx((prev) => (prev + 1) % newsList.length);
    }, 5500);
    return () => window.clearInterval(id);
  }, [newsList.length]);

  const weekday = getWeekdayName(world.day);
  const event = getWeeklyEvent(world.day);
  const currentNews = newsList[newsIdx % Math.max(1, newsList.length)];

  const toneColor =
    currentNews?.tone === 'up'
      ? 'text-rose-300'
      : currentNews?.tone === 'down'
        ? 'text-emerald-300'
        : currentNews?.tone === 'warn'
          ? 'text-amber-300'
          : 'text-cyan-200';

  return (
    <div className="mb-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-night-950/65 px-3 py-2 backdrop-blur">
        {/* Date & time */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-bold text-zinc-100">
            <Calendar className="h-3.5 w-3.5 text-orange-400" />
            Ngày {world.day} • {weekday}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-semibold text-zinc-200">
            <TimeIcon time={world.timeOfDay} />
            {TIME_LABEL[world.timeOfDay]}
          </span>
          {event && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-night-950"
              style={{ backgroundColor: event.color }}
              title={event.description}
            >
              <Sparkles className="h-3 w-3" />
              {event.shortLabel}
            </span>
          )}
        </div>

        {/* 3-day weather forecast */}
        <div className="flex items-center gap-1.5">
          {world.weatherForecast.map((wx, idx) => (
            <span
              key={idx}
              title={`${idx === 0 ? 'Hôm nay' : idx === 1 ? 'Ngày mai' : 'Ngày kia'}: ${WEATHER_LABEL[wx]}`}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold ${
                idx === 0
                  ? 'border-cyan-400/35 bg-cyan-500/10 text-cyan-100'
                  : 'border-white/[0.06] bg-white/[0.02] text-zinc-400'
              }`}
            >
              <span className="opacity-70">{idx === 0 ? 'Nay' : idx === 1 ? 'Mai' : 'Kia'}</span>
              <WeatherIcon weather={wx} className="h-3 w-3" />
              <span className="hidden sm:inline">{WEATHER_SHORT[wx]}</span>
            </span>
          ))}
        </div>

        {/* Time controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={advanceTimeOfDay}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-bold text-zinc-200 transition hover:border-orange-400/40 hover:bg-orange-500/10 hover:text-orange-200 active:scale-95"
            title="Chuyển sang buổi tiếp theo"
          >
            <SkipForward className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sang buổi</span>
          </button>
          <button
            type="button"
            onClick={restOvernight}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/20 active:scale-95"
            title="Nghỉ qua đêm, sang sáng ngày mới & cập nhật tin thị trường"
          >
            <Moon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Qua đêm</span>
          </button>
        </div>
      </div>

      {/* Market News Ticker */}
      {currentNews && (
        <button
          type="button"
          onClick={() => setNewsIdx((prev) => (prev + 1) % newsList.length)}
          className="flex w-full items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-1.5 text-left text-[11px] transition hover:border-white/15"
          title="Chạm để xem tin tiếp theo"
        >
          <Newspaper className="h-3.5 w-3.5 shrink-0 text-orange-400" />
          <span className="shrink-0 text-[9px] font-black uppercase tracking-wider text-zinc-500">
            Tin Phố Đêm {newsIdx + 1}/{newsList.length}
          </span>
          <span className={`truncate font-medium ${toneColor}`}>{currentNews.headline}</span>
        </button>
      )}
    </div>
  );
}
