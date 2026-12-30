import { padZero } from './math';

export function formatMoney(value: number): string {
  const rounded = Math.round(value);
  return `${rounded.toLocaleString('vi-VN')}đ`;
}

export function formatSignedMoney(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${formatMoney(Math.abs(value))}`;
}

/** 00.000s */
export function formatTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--.---s';
  const safe = Math.max(0, ms);
  const totalSeconds = safe / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  const millis = Math.floor(safe % 1000);
  if (minutes > 0) {
    return `${padZero(minutes)}:${padZero(seconds)}.${padZero(millis, 3)}`;
  }
  return `${padZero(seconds)}.${padZero(millis, 3)}s`;
}

export function formatTimeDelta(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--';
  const sign = ms > 0 ? '+' : ms < 0 ? '-' : '';
  return `${sign}${formatTime(Math.abs(ms))}`;
}

export function formatSeconds(ms: number | null | undefined, digits = 2): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '--';
  return `${(ms / 1000).toFixed(digits)}s`;
}

export function formatKmh(value: number): string {
  return `${Math.round(value)}`;
}

export function formatHp(value: number, digits = 1): string {
  return `${value.toFixed(digits)} HP`;
}

export function formatTorque(value: number, digits = 1): string {
  return `${value.toFixed(digits)} Nm`;
}

export function formatSigned(value: number, digits = 1, suffix = ''): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(digits)}${suffix}`;
}

export function formatWeight(value: number): string {
  return `${Math.round(value)} kg`;
}

export function formatRpm(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')} RPM`;
}

export function formatSignedPercent(value: number, digits = 1): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(digits)}%`;
}

export function formatDate(timestamp: number): string {
  const d = new Date(timestamp);
  const day = padZero(d.getDate());
  const month = padZero(d.getMonth() + 1);
  const hour = padZero(d.getHours());
  const minute = padZero(d.getMinutes());
  return `${hour}:${minute} ${day}/${month}`;
}

export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString('vi-VN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** Tổng Rep cần để đạt một cấp độ (cấp 1 = 0 Rep). */
export function repForLevel(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return 30 * (l - 1) * l;
}

export function levelFromRep(rep: number): number {
  const safe = Math.max(0, rep);
  let level = 1;
  while (level < 99 && repForLevel(level + 1) <= safe) level += 1;
  return level;
}

const LEVEL_TITLES = [
  'Tay Mơ',
  'Thợ Vọc Xe',
  'Tay Đua Phố',
  'Cao Thủ Đêm',
  'Bậc Thầy Tốc Độ',
  'Huyền Thoại Đường Đêm',
];

export function levelTitle(level: number): string {
  const idx = Math.min(LEVEL_TITLES.length - 1, Math.max(0, level - 1));
  return LEVEL_TITLES[idx];
}

export interface LevelInfo {
  level: number;
  title: string;
  currentRep: number;
  levelStartRep: number;
  nextLevelRep: number;
  progress: number;
}

export function levelInfoFromRep(rep: number): LevelInfo {
  const safe = Math.max(0, rep);
  const level = levelFromRep(safe);
  const levelStartRep = repForLevel(level);
  const nextLevelRep = repForLevel(level + 1);
  const span = Math.max(1, nextLevelRep - levelStartRep);
  return {
    level,
    title: levelTitle(level),
    currentRep: safe,
    levelStartRep,
    nextLevelRep,
    progress: Math.min(1, Math.max(0, (safe - levelStartRep) / span)),
  };
}
