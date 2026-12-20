// Pure date helpers for Split's stored `YYYY-MM-DD` days. Tested in dates.test.ts.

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
] as const;

export { isIsoDate, isoToDate } from '@/utils/iso-date';

/** `2026-12` → "December 2026". */
export const monthLabel = (month: string): string => {
  const [year, mon = '1'] = month.split('-');
  return `${monthNames[Number(mon) - 1] ?? ''} ${year}`;
};

/** `2026-12-05` → "Dec 5". */
export const shortDay = (date: string): string => {
  const [, mon = '1', day = '1'] = date.split('-');
  return `${(monthNames[Number(mon) - 1] ?? '').slice(0, 3)} ${Number(day)}`;
};
