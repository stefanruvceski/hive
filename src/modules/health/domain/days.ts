// Calendar math on stored days (`YYYY-MM-DD`). Weeks start on Monday; weekdays are 1 (Monday) to 7.
import { toIsoDate } from '@/utils/format-date';
import { isoToDate } from '@/utils/iso-date';

const shortDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const longDays = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;
const longMonths = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const DAY_MS = 86_400_000;

/** Days since the epoch: one number per calendar day, so differences ignore clock changes. */
const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY_MS);

const fromNumber = (value: number) => new Date(value * DAY_MS).toISOString().slice(0, 10);

export const addDays = (day: string, count: number): string => fromNumber(dayNumber(day) + count);

export const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

/** 1 = Monday … 7 = Sunday. (Day 0 of the epoch was a Thursday.) */
export const weekdayOf = (day: string): number => ((((dayNumber(day) + 3) % 7) + 7) % 7) + 1;

export const mondayOf = (day: string): string => addDays(day, 1 - weekdayOf(day));

export const weekOf = (monday: string): string[] =>
  Array.from({ length: 7 }, (_, index) => addDays(monday, index));

/** `YYYY-MM` */
export const monthOf = (day: string): string => day.slice(0, 7);

export function daysOfMonth(month: string): string[] {
  const first = `${month}-01`;
  const [year = 0, number = 1] = month.split('-').map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return Array.from({ length }, (_, index) => addDays(first, index));
}

/** The month `count` months later (or earlier). */
export function shiftMonth(month: string, count: number): string {
  const [year = 0, number = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, 7);
}

export const monthName = (month: string): string => longMonths[Number(month.slice(5, 7)) - 1] ?? '';

export const weekdayShort = (weekday: number): string => shortDays[weekday - 1] ?? '';

export const dayShort = (day: string): string => weekdayShort(weekdayOf(day));

export const dayLong = (day: string): string => longDays[weekdayOf(day) - 1] ?? '';

/** "31 Oct" */
export const dateShort = (day: string): string =>
  `${Number(day.slice(8))} ${monthName(day).slice(0, 3)}`;

/** "26 Oct – 1 Nov", "5 – 11 Oct" */
export function weekRange(monday: string): string {
  const sunday = addDays(monday, 6);
  return monthOf(monday) === monthOf(sunday)
    ? `${Number(monday.slice(8))} – ${dateShort(sunday)}`
    : `${dateShort(monday)} – ${dateShort(sunday)}`;
}

/** "Today", "Yesterday", "Tuesday", "Tue 3 Nov" */
export function dayName(day: string, today: string): string {
  const ago = daysBetween(day, today);
  if (ago === 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  if (ago === -1) return 'Tomorrow';
  return Math.abs(ago) < 7 ? dayLong(day) : `${dayShort(day)} ${dateShort(day)}`;
}

/** A stored day and `HH:MM` as a moment on this phone. */
export function momentOf(day: string, time: string): Date {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  const date = isoToDate(day);
  date.setHours(hour, minute, 0, 0);
  return date;
}

/** `HH:MM` of a moment on this phone. */
export const clockOf = (moment: Date): string =>
  `${String(moment.getHours()).padStart(2, '0')}:${String(moment.getMinutes()).padStart(2, '0')}`;

export { toIsoDate };
