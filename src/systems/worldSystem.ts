import { PART_CATEGORIES } from '../data/parts';
import type { PartCategory } from '../types/bike';
import type { MarketNewsItem, TimeOfDay, WeeklyEventInfo, WorldState, WorldWeather } from '../types/world';
import { clamp, mulberry32 } from '../utils/math';

export const TIME_ORDER: TimeOfDay[] = ['morning', 'afternoon', 'evening', 'night'];

export const TIME_LABEL: Record<TimeOfDay, string> = {
  morning: 'Sáng',
  afternoon: 'Chiều',
  evening: 'Tối',
  night: 'Đêm',
};

export const WEEKDAY_NAMES = [
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
  'Chủ nhật',
];

export const WEATHER_LABEL: Record<WorldWeather, string> = {
  dry: 'Khô ráo',
  damp: 'Ẩm sương',
  rain: 'Mưa phùn',
  storm: 'Mưa giông',
};

export const WEATHER_SHORT: Record<WorldWeather, string> = {
  dry: 'Khô',
  damp: 'Sương',
  rain: 'Mưa',
  storm: 'Giông',
};

export const WEEKLY_EVENTS: Record<number, WeeklyEventInfo> = {
  // 0 = Thứ 2, ..., 3 = Thứ 5, 4 = Thứ 6, 6 = Chủ nhật
  3: {
    id: 'rare_market',
    title: 'Chợ Đêm Đồ Hiếm',
    shortLabel: 'T5: Đồ Hiếm',
    description: 'Sàn đấu giá ưu tiên xuất hiện phụ tùng Stage 2–3 hiếm.',
    color: '#a855f7',
  },
  4: {
    id: 'off_club',
    title: 'Đêm Off-Club Kho Kiểng',
    shortLabel: 'T6: Off-Club',
    description: 'Đêm giao lưu thẩm mỹ xe theo chủ đề tuần, thưởng tiền & Danh tiếng.',
    color: '#ec4899',
  },
  6: {
    id: 'weekend_open',
    title: 'Giải Open Cuối Tuần',
    shortLabel: 'CN: Open x2',
    description: 'Mọi kèo giải đấu cuối tuần được nhân đôi tiền thưởng & Rep.',
    color: '#f97316',
  },
};

export function getWeekdayIndex(day: number): number {
  return ((Math.max(1, Math.floor(day)) - 1) % 7 + 7) % 7;
}

export function getWeekdayName(day: number): string {
  return WEEKDAY_NAMES[getWeekdayIndex(day)] ?? 'Thứ 2';
}

export function getWeeklyEvent(day: number): WeeklyEventInfo | null {
  return WEEKLY_EVENTS[getWeekdayIndex(day)] ?? null;
}

function rollWeather(rng: () => number, prev: WorldWeather): WorldWeather {
  const r = rng();
  if (prev === 'storm') {
    if (r < 0.35) return 'rain';
    if (r < 0.65) return 'damp';
    return 'dry';
  }
  if (prev === 'rain') {
    if (r < 0.2) return 'storm';
    if (r < 0.55) return 'damp';
    if (r < 0.85) return 'dry';
    return 'rain';
  }
  if (r < 0.52) return 'dry';
  if (r < 0.78) return 'damp';
  if (r < 0.94) return 'rain';
  return 'storm';
}

const NEWS_POOL: Array<Omit<MarketNewsItem, 'id'>> = [
  {
    headline: 'Hội chơi xe gom mạnh Lòng/Trái 62mm — giá Máy tăng 25% hôm nay.',
    tone: 'up',
    category: 'engine',
    priceDelta: 0.25,
  },
  {
    headline: 'Xưởng xả kho lô Nòng & Dên tồn — giá phụ tùng Máy giảm 18%.',
    tone: 'down',
    category: 'engine',
    priceDelta: -0.18,
  },
  {
    headline: 'Pô Titan & Carbon đang cháy hàng — giá Pô tăng 20%.',
    tone: 'up',
    category: 'exhaust',
    priceDelta: 0.2,
  },
  {
    headline: 'Thợ hàn phố đêm khuyến mãi — giá Pô hạ nhẹ 15%.',
    tone: 'down',
    category: 'exhaust',
    priceDelta: -0.15,
  },
  {
    headline: 'Đợt nhập chip IC/ECU mới về cảng — giá IC & ECU giảm 16%.',
    tone: 'down',
    category: 'ecu',
    priceDelta: -0.16,
  },
  {
    headline: 'Phong trào map ECU bùng nổ — giá IC & ECU tăng 22%.',
    tone: 'up',
    category: 'ecu',
    priceDelta: 0.22,
  },
  {
    headline: 'Nhiều xe độ cháy bố nồi — giá Nồi tăng 18% hôm nay.',
    tone: 'up',
    category: 'clutch',
    priceDelta: 0.18,
  },
  {
    headline: 'Đại lý xả hàng Gắp nhôm — giá Gắp sau giảm 20%.',
    tone: 'down',
    category: 'swingarm',
    priceDelta: -0.2,
  },
  {
    headline: 'Mùa nóng kéo dài — nhu cầu Két nước & Tản nhiệt tăng 22%.',
    tone: 'up',
    category: 'cooling',
    priceDelta: 0.22,
  },
  {
    headline: 'Lô bình NOS mới về chợ đêm — giá Nitro giảm 17%.',
    tone: 'down',
    category: 'nitro',
    priceDelta: -0.17,
  },
  {
    headline: 'Khu đường trường đêm nay gió mạnh — lực cản gió tăng 10%.',
    tone: 'warn',
    windDragMult: 1.1,
  },
  {
    headline: 'Cò xe báo lô xác xe cũ giá mềm vừa cập bến chợ đêm.',
    tone: 'info',
    usedBikeDiscount: 0.15,
  },
  {
    headline: 'Dân đua chuộng dáng nhẹ — giá Dàn đầu / Aero tăng 18%.',
    tone: 'up',
    category: 'aero',
    priceDelta: 0.18,
  },
];

export function createBaseMultipliers(): Record<PartCategory, number> {
  const out = {} as Record<PartCategory, number>;
  for (const cat of PART_CATEGORIES) out[cat] = 1;
  return out;
}

export function generateDayNewsAndMarket(
  day: number,
  todayWeather: WorldWeather,
): {
  marketNews: MarketNewsItem[];
  priceMultipliers: Record<PartCategory, number>;
  windDragMult: number;
} {
  const rng = mulberry32(day * 7919 + 421);
  const pool = [...NEWS_POOL].sort(() => rng() - 0.5);
  const pickedCount = rng() > 0.4 ? 3 : 2;
  const picked = pool.slice(0, pickedCount);

  const priceMultipliers = createBaseMultipliers();
  let windDragMult = 1;
  const marketNews: MarketNewsItem[] = [];

  for (let i = 0; i < picked.length; i += 1) {
    const item = picked[i];
    marketNews.push({ ...item, id: `day-${day}-n-${i}` });
    if (item.category && typeof item.priceDelta === 'number') {
      priceMultipliers[item.category] = clamp(
        priceMultipliers[item.category] + item.priceDelta,
        0.75,
        1.45,
      );
    }
    if (typeof item.windDragMult === 'number') {
      windDragMult = Math.max(windDragMult, item.windDragMult);
    }
  }

  // Weather directly shifts tire & cooling demand
  if (todayWeather === 'rain' || todayWeather === 'storm') {
    priceMultipliers.tires = clamp(priceMultipliers.tires + (todayWeather === 'storm' ? 0.25 : 0.15), 0.75, 1.45);
    priceMultipliers.cooling = clamp(priceMultipliers.cooling - 0.08, 0.75, 1.45);
    marketNews.unshift({
      id: `day-${day}-wx`,
      headline:
        todayWeather === 'storm'
          ? 'Mưa giông lớn — giá Lốp tăng vọt 25%, đường trơn cực gắt!'
          : 'Trời mưa phùn — nhu cầu Lốp bám ướt tăng 15% hôm nay.',
      tone: 'warn',
      category: 'tires',
      priceDelta: todayWeather === 'storm' ? 0.25 : 0.15,
    });
    if (todayWeather === 'storm') windDragMult = Math.max(windDragMult, 1.08);
  } else if (todayWeather === 'dry') {
    priceMultipliers.cooling = clamp(priceMultipliers.cooling + 0.05, 0.75, 1.45);
  }

  // Weekly event flavor headline
  const event = getWeeklyEvent(day);
  if (event) {
    marketNews.unshift({
      id: `day-${day}-evt`,
      headline: `Sự kiện ${getWeekdayName(day)}: ${event.title} — ${event.description}`,
      tone: 'info',
    });
  }

  // Round cleanly to 2 decimal places
  for (const cat of PART_CATEGORIES) {
    priceMultipliers[cat] = Math.round(priceMultipliers[cat] * 100) / 100;
  }

  return { marketNews: marketNews.slice(0, 4), priceMultipliers, windDragMult };
}

export function createInitialWorldState(day = 1): WorldState {
  const rng = mulberry32(day * 1031 + 17);
  const d0: WorldWeather = 'dry';
  const d1 = rollWeather(rng, d0);
  const d2 = rollWeather(rng, d1);
  const market = generateDayNewsAndMarket(day, d0);
  return {
    day,
    timeOfDay: 'night',
    weatherForecast: [d0, d1, d2],
    marketNews: market.marketNews,
    priceMultipliers: market.priceMultipliers,
    windDragMult: market.windDragMult,
  };
}

export function rollNextDay(prev: WorldState): WorldState {
  const nextDay = prev.day + 1;
  const rng = mulberry32(nextDay * 3571 + 99);
  const d0 = prev.weatherForecast[1];
  const d1 = prev.weatherForecast[2];
  const d2 = rollWeather(rng, d1);
  const market = generateDayNewsAndMarket(nextDay, d0);
  return {
    day: nextDay,
    timeOfDay: 'morning',
    weatherForecast: [d0, d1, d2],
    marketNews: market.marketNews,
    priceMultipliers: market.priceMultipliers,
    windDragMult: market.windDragMult,
  };
}

export function advanceTime(prev: WorldState): { world: WorldState; rolledDay: boolean } {
  const idx = TIME_ORDER.indexOf(prev.timeOfDay);
  if (idx < 0 || idx === TIME_ORDER.length - 1) {
    return { world: rollNextDay(prev), rolledDay: true };
  }
  return {
    world: { ...prev, timeOfDay: TIME_ORDER[idx + 1] },
    rolledDay: false,
  };
}

/** Apply live market price multiplier to a part's retail price. */
export function getDynamicPartPrice(basePrice: number, category: PartCategory, world: WorldState): number {
  if (basePrice <= 0) return 0;
  const mult = clamp(world.priceMultipliers[category] ?? 1, 0.75, 1.45);
  return Math.max(50_000, Math.round((basePrice * mult) / 10_000) * 10_000);
}

/** Safe normalizer for persisted WorldState saves. */
export function sanitizeWorldState(raw: unknown): WorldState {
  if (!raw || typeof raw !== 'object') return createInitialWorldState(1);
  const src = raw as Partial<WorldState>;
  const day = typeof src.day === 'number' && Number.isFinite(src.day) && src.day >= 1 ? Math.floor(src.day) : 1;
  const timeOfDay: TimeOfDay =
    src.timeOfDay && TIME_ORDER.includes(src.timeOfDay) ? src.timeOfDay : 'night';
  const validWx: WorldWeather[] = ['dry', 'damp', 'rain', 'storm'];
  const forecastRaw = Array.isArray(src.weatherForecast) ? src.weatherForecast : [];
  const d0 = validWx.includes(forecastRaw[0] as WorldWeather) ? (forecastRaw[0] as WorldWeather) : 'dry';
  const d1 = validWx.includes(forecastRaw[1] as WorldWeather) ? (forecastRaw[1] as WorldWeather) : 'damp';
  const d2 = validWx.includes(forecastRaw[2] as WorldWeather) ? (forecastRaw[2] as WorldWeather) : 'dry';

  const market = generateDayNewsAndMarket(day, d0);
  const priceMultipliers = { ...market.priceMultipliers };
  if (src.priceMultipliers && typeof src.priceMultipliers === 'object') {
    for (const cat of PART_CATEGORIES) {
      const v = (src.priceMultipliers as Record<string, unknown>)[cat];
      if (typeof v === 'number' && Number.isFinite(v)) {
        priceMultipliers[cat] = clamp(v, 0.75, 1.45);
      }
    }
  }

  return {
    day,
    timeOfDay,
    weatherForecast: [d0, d1, d2],
    marketNews: Array.isArray(src.marketNews) && src.marketNews.length > 0 ? src.marketNews : market.marketNews,
    priceMultipliers,
    windDragMult:
      typeof src.windDragMult === 'number' && Number.isFinite(src.windDragMult)
        ? clamp(src.windDragMult, 0.9, 1.3)
        : market.windDragMult,
  };
}
