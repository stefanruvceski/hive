// Pure money arithmetic shared by Money and Split: amounts are integer minor units (para/cents),
// never floats. Tested in amount.test.ts.

/** Currencies offered in V1 (all with two decimals). RSD is the base. */
export const currencies = ['RSD', 'EUR', 'USD', 'CHF', 'GBP'] as const;
export type Currency = (typeof currencies)[number];
export const baseCurrency: Currency = 'RSD';

/** Largest amount accepted, in minor units: keeps arithmetic far inside safe integers. */
export const maxMinor = 99_999_999_999;

/**
 * Field text as a plain decimal with a dot, read the Serbian way as well: "1.234,56" → "1234.56",
 * "1.234.567" → "1234567", "12,5" → "12.5", spaces (also no-break) and "−" allowed. A lone dot
 * stays a decimal point ("1.234" → "1.234"), as on the decimal keypad. Anything else comes back
 * unchanged for the caller's own check to refuse.
 */
export function normalizeDecimal(text: string): string {
  const t = text
    .trim()
    .replace(/[\s\u00A0\u202F]/g, '')
    .replace('−', '-');
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(t) || /^-?\d{1,3}(\.\d{3}){2,}$/.test(t)) {
    return t.replace(/\./g, '').replace(',', '.');
  }
  return (t.match(/,/g) ?? []).length === 1 && !t.includes('.') ? t.replace(',', '.') : t;
}

/** "12", "12.5", "12,50", "1.234,50" → minor units; null for anything else, zero and too large included. */
export function parseAmount(text: string): number | null {
  const match = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(normalizeDecimal(text));
  if (!match) return null;
  const minor = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return minor > 0 && minor <= maxMinor ? minor : null;
}

/** Whole units with thousands separators and no currency: 123450 → "1,235"; a minus sign for negative. */
export function formatWhole(minor: number): string {
  const whole = String(Math.round(Math.abs(minor) / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${minor < 0 && whole !== '0' ? '−' : ''}${whole}`;
}

/** "1,234.50 EUR"; dinars are shown whole ("1,235 RSD"); a minus sign for negative. */
export function formatMinor(minor: number, currency: string = baseCurrency): string {
  if (currency === baseCurrency) return `${formatWhole(minor)} ${currency}`;
  const sign = minor < 0 ? '−' : '';
  const abs = Math.abs(minor);
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${whole}.${String(abs % 100).padStart(2, '0')} ${currency}`;
}

/**
 * An entry's own amount: like `formatMinor`, but dinars keep their para when there are any
 * ("3,000.61 RSD"), so a receipt's 3.000,61 is not shown as 3,001. Totals stay whole.
 */
export function formatExact(minor: number, currency: string = baseCurrency): string {
  if (currency !== baseCurrency || minor % 100 === 0) return formatMinor(minor, currency);
  const sign = minor < 0 ? '−' : '';
  const abs = Math.abs(minor);
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${whole}.${String(abs % 100).padStart(2, '0')} ${currency}`;
}

/**
 * Minor units as a Serbian receipt prints them: 837998 → "8.379,98" (dot thousands, comma
 * decimals, hyphen minus). Wallet uses it so amounts match the paper; Money and Split use
 * `formatMinor`/`formatExact` with the currency.
 */
export function formatPrinted(minor: number): string {
  const negative = minor < 0;
  const abs = Math.abs(Math.round(minor));
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negative ? '-' : ''}${whole},${String(abs % 100).padStart(2, '0')}`;
}

/** Minor units as the text a field shows: 1250 → "12.50". */
export const minorToText = (minor: number): string => (minor / 100).toFixed(2);

/** A positive rate with up to six decimals ("117,2" or "117.2"); null otherwise. */
export function parseRate(text: string): number | null {
  const match = /^(\d{1,6})(?:\.(\d{1,6}))?$/.exec(normalizeDecimal(text));
  if (!match) return null;
  const rate = Number(`${match[1]}.${match[2] ?? '0'}`);
  return rate > 0 ? rate : null;
}

/** The RSD value of an amount at a rate (RSD per unit), rounded to the nearest para. */
export function toRsdMinor(amountMinor: number, rate: number): number {
  const value = Math.round(amountMinor * rate);
  // A result past 2^53 has lost its last digits; a non-finite rate gives NaN or Infinity.
  if (!Number.isSafeInteger(value)) throw new RangeError('Amount is too large to convert.');
  return value;
}

/** `toRsdMinor` for display while typing: null instead of a throw when the result cannot be exact. */
export function tryRsdMinor(amountMinor: number, rate: number): number | null {
  const value = Math.round(amountMinor * rate);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Splits `total` over weights so the parts add up to exactly `total` (largest remainder). A
 * negative total gives negative parts; nothing to weigh gives zeros.
 */
export function allocate(total: number, weights: readonly number[]): number[] {
  if (total < 0) return allocate(-total, weights).map((part) => (part === 0 ? 0 : -part));
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return weights.map(() => 0);
  const shares = weights.map((weight) => (total * weight) / sum);
  const parts = shares.map(Math.floor);
  let left = total - parts.reduce((a, b) => a + b, 0);
  const order = shares
    .map((share, index) => ({ index, rest: share - Math.floor(share) }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    parts[index] = (parts[index] ?? 0) + 1;
    left -= 1;
  }
  return parts;
}
