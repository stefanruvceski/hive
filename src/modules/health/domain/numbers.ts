// How health numbers are written. Separators follow the app's number format setting.
import { joinNumber } from '@/utils/number-format';

/** 1234.56 with 1 decimal → "1.234,6" (or "1,234.6"). */
export function formatNumber(value: number, decimals = 0): string {
  const [whole = '0', fraction = ''] = Math.abs(value).toFixed(decimals).split('.');
  const text = joinNumber(whole, fraction);
  return value < 0 && Number(value.toFixed(decimals)) !== 0 ? `−${text}` : text;
}

/** Without a useless ".0": 16 → "16", 72.5 → "72,5". */
export const formatShort = (value: number): string =>
  formatNumber(value, Math.abs(value - Math.round(value)) < 0.05 ? 0 : 1);

/** A target as it was set: 7.25 → "7,25", 7.5 → "7,5", 8000 → "8.000". */
export function formatExact(value: number): string {
  const decimals = [0, 1].find((count) => Math.abs(value - Number(value.toFixed(count))) < 0.005);
  return formatNumber(value, decimals ?? 2);
}

export const formatKg = (kg: number): string => `${formatShort(kg)} kg`;

/** Reads "82,4" and "82.4"; null for anything that is not a person's weight. */
export function readKg(text: string): number | null {
  const kg = Number(text.trim().replace(',', '.'));
  return kg >= 20 && kg <= 400 ? kg : null;
}

/** "+1,2 kg", "−3 bpm", "0 kg" */
export function formatSigned(value: number, unit = '', decimals?: number): string {
  const size = Math.abs(value);
  const text = decimals === undefined ? formatShort(size) : formatNumber(size, decimals);
  const zero = Number(size.toFixed(decimals ?? 1)) === 0;
  return `${zero ? '' : value > 0 ? '+' : '−'}${text}${unit ? ` ${unit}` : ''}`;
}

/** 42:10, 1:02:10 */
export function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

export const formatMinutes = (seconds: number): string => `${Math.round(seconds / 60)} min`;

/** "7h 32m" */
export function formatHours(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** "45m", "1h 20m" */
export const formatSpan = (minutes: number): string =>
  minutes >= 60 ? formatHours(minutes * 60) : `${Math.round(minutes)}m`;

/** "850 m", "5,24 km" */
export const formatDistance = (meters: number): string =>
  meters >= 1000 ? `${formatNumber(meters / 1000, 2)} km` : `${Math.round(meters)} m`;

export const average = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;

export const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

/** The values that are there. */
export const present = <T>(values: readonly (T | null | undefined)[]): T[] =>
  values.filter((value): value is T => value !== null && value !== undefined);

export const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));
