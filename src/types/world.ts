import type { PartCategory } from './bike';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

export type WorldWeather = 'dry' | 'damp' | 'rain' | 'storm';

export interface MarketNewsItem {
  id: string;
  headline: string;
  tone: 'up' | 'down' | 'warn' | 'info';
  /** Optional category affected by this news item. */
  category?: PartCategory;
  /** Multiplicative price delta applied to `category` (e.g. +0.25 means +25%). */
  priceDelta?: number;
  /** Optional aerodynamic drag multiplier (e.g. 1.1 = +10% wind drag). */
  windDragMult?: number;
  /** Hint for used bike discounts (Phase 2). */
  usedBikeDiscount?: number;
}

export interface WeeklyEventInfo {
  id: 'rare_market' | 'off_club' | 'weekend_open';
  title: string;
  shortLabel: string;
  description: string;
  color: string;
}

export interface WorldState {
  /** Starts at 1. */
  day: number;
  timeOfDay: TimeOfDay;
  /** 3-day rolling forecast: [today, tomorrow, dayAfter]. */
  weatherForecast: [WorldWeather, WorldWeather, WorldWeather];
  /** Generated headlines for the current day. */
  marketNews: MarketNewsItem[];
  /** Live market price multiplier per category (0.75 -> 1.45). */
  priceMultipliers: Record<PartCategory, number>;
  /** Extra aerodynamic drag from wind (1.0 normal, 1.08–1.12 windy). */
  windDragMult: number;
}
