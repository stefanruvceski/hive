// Pure date helpers on `YYYY-MM-DD` / `YYYY-MM` strings; no time zones involved. Tested in dates.test.ts.

const utc = (date: string) => {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};

export const addDays = (date: string, days: number): string => {
  const moved = utc(date);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
};

/** Monday = 1 … Sunday = 7. */
export const isoWeekday = (date: string): number => utc(date).getUTCDay() || 7;

export const monthOf = (date: string): string => date.slice(0, 7);

/** Whether a text (a route param) is a `YYYY-MM` month. */
export const isMonth = (text: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(text);

export const daysInMonth = (month: string): number => {
  const [year = 0, mon = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(year, mon, 0)).getUTCDate();
};

export const shiftMonth = (month: string, delta: number): string => {
  const [year = 0, mon = 1] = month.split('-').map(Number);
  const index = year * 12 + (mon - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
};

const monthNames = [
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
];

/** "November 2026". */
export const monthLabel = (month: string): string => {
  const [year, mon = '1'] = month.split('-');
  return `${monthNames[Number(mon) - 1] ?? ''} ${year}`;
};

/** First and last day of a month. */
export const monthBounds = (month: string): { from: string; to: string } => ({
  from: `${month}-01`,
  to: `${month}-${String(daysInMonth(month)).padStart(2, '0')}`,
});

/** A month with the ones before and after it: what a screen that steps through months reads. */
export const monthWindow = (month: string, back = 1): { from: string; to: string } => ({
  from: monthBounds(shiftMonth(month, -back)).from,
  to: monthBounds(shiftMonth(month, 1)).to,
});

/** `day`'s place in another month, clamped to its last day: what a new entry there starts with. */
export const sameDayIn = (month: string, day: string): string =>
  `${month}-${String(Math.min(Number(day.slice(8, 10)), daysInMonth(month))).padStart(2, '0')}`;

export { isIsoDate, isoToDate } from '@/utils/iso-date';

/** The local calendar day of a date as `YYYY-MM-DD`. */
export { toIsoDate as dateToIso } from '@/utils/format-date';
