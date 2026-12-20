const formatter = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * A date for display. A stored day (`YYYY-MM-DD`) is that day on the phone's calendar: `new Date`
 * would read it as UTC midnight, the previous day west of Greenwich. Anything that is not a valid
 * date comes back as given (or empty), never a thrown RangeError.
 */
export function formatDate(date: Date | string | number): string {
  const day = typeof date === 'string' ? DAY.exec(date) : null;
  const value = day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(date);
  if (Number.isNaN(value.getTime())) return typeof date === 'string' ? date : '';
  return formatter.format(value);
}

/**
 * `YYYY-MM-DD` in the phone's time zone: the format dates are stored in. Never a display format, so
 * a display preference can't change what is saved.
 */
export function toIsoDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
