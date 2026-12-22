import { joinNumber } from '@/utils/number-format';

const units = ['bytes', 'KB', 'MB', 'GB'];

/** A size as a person reads it, one decimal from MB up: "812 KB", "3,4 MB" (in the number format). */
export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  const [whole = '0', fraction = ''] = value.toFixed(unit >= 2 ? 1 : 0).split('.');
  return `${joinNumber(whole, fraction === '0' ? '' : fraction)} ${units[unit]}`;
}
