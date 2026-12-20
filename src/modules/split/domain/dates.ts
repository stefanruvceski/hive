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

/** A real calendar day written as `YYYY-MM-DD`. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year = 0, month = 0, day = 0] = value.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/** A `YYYY-MM-DD` day as a local date at noon, which no time zone shifts to another day. */
export const isoToDate = (date: string): Date => {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
};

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
