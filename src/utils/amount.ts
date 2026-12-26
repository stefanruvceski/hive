// Pure money arithmetic shared by Money and Split: amounts are integer minor units (para/cents),
// never floats. Numbers are written in the app's number format (number-format.ts); a field reads both
// the Serbian and the English way. Tested in amount.test.ts.

import { getNumberFormat, joinNumber, type NumberFormat, toFieldText } from './number-format';

/** Currencies offered in V1 (all with two decimals). RSD is the base. */
export const currencies = ['RSD', 'EUR', 'USD', 'CHF', 'GBP'] as const;
export type Currency = (typeof currencies)[number];
export const baseCurrency: Currency = 'RSD';

/** Largest amount accepted, in minor units: keeps arithmetic far inside safe integers. */
export const maxMinor = 99_999_999_999;

const minus = '−';

/**
 * Field text as a plain decimal with a dot, read either way: "1.234,56" and "1,234.56" → "1234.56",
 * "1.234.567" → "1234567", "12,5" → "12.5", spaces (also no-break) and "−" allowed. One separator
 * alone is a decimal one ("1.234" → "1.234"), as on the decimal keypad. Anything else comes back
 * unchanged for the caller's own check to refuse.
 */
export function normalizeDecimal(text: string): string {
  const t = text
    .trim()
    .replace(/[\s\u00A0\u202F]/g, '')
    .replace(minus, '-');
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(t) || /^-?\d{1,3}(\.\d{3}){2,}$/.test(t)) {
    return t.replace(/\./g, '').replace(',', '.');
  }
  if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(t) || /^-?\d{1,3}(,\d{3}){2,}$/.test(t)) {
    return t.replace(/,/g, '');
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

/**
 * Why `parseAmount` refused a text, for the person who typed it. "1.234" gets its own answer: one
 * separator with three digits after it is most likely a thousand, but guessing could be 1000× off.
 */
export function amountError(text: string): string {
  const plain = normalizeDecimal(text);
  if (/^\d{1,3}\.\d{3}$/.test(plain)) {
    const whole = plain.replace('.', '');
    return `Did you mean ${whole}? Type the amount without a thousands separator.`;
  }
  if (/^\d+(\.\d{1,2})?$/.test(plain) && Number(plain) * 100 > maxMinor) {
    return 'That amount is too large.';
  }
  return 'Enter an amount greater than zero.';
}

/** The whole part of minor units and its two decimals, both as digits. */
const digitsOf = (minor: number) => ({
  whole: String(Math.floor(Math.abs(minor) / 100)),
  fraction: String(Math.abs(minor) % 100).padStart(2, '0'),
});

/** Whole units with thousands separators and no currency: 123450 → "1.235"; a minus sign for negative. */
export function formatWhole(minor: number, format: NumberFormat = getNumberFormat()): string {
  const whole = String(Math.round(Math.abs(minor) / 100));
  return `${minor < 0 && whole !== '0' ? minus : ''}${joinNumber(whole, '', format)}`;
}

/** "1.234,50 EUR"; dinars are shown whole ("1.235 RSD"); a minus sign for negative. */
export function formatMinor(
  minor: number,
  currency: string = baseCurrency,
  format: NumberFormat = getNumberFormat(),
): string {
  if (currency === baseCurrency) return `${formatWhole(minor, format)} ${currency}`;
  const { whole, fraction } = digitsOf(minor);
  return `${minor < 0 ? minus : ''}${joinNumber(whole, fraction, format)} ${currency}`;
}

/**
 * An entry's own amount: like `formatMinor`, but dinars keep their para when there are any
 * ("3.000,61 RSD"), so a receipt's 3.000,61 is not shown as 3.001. Totals stay whole.
 */
export function formatExact(
  minor: number,
  currency: string = baseCurrency,
  format: NumberFormat = getNumberFormat(),
): string {
  if (currency !== baseCurrency || minor % 100 === 0) return formatMinor(minor, currency, format);
  const { whole, fraction } = digitsOf(minor);
  return `${minor < 0 ? minus : ''}${joinNumber(whole, fraction, format)} ${currency}`;
}

/**
 * Minor units as a receipt prints them: always two decimals, a hyphen for minus and no currency:
 * 837998 → "8.379,98". Wallet uses it so amounts match the paper.
 */
export function formatPrinted(minor: number, format: NumberFormat = getNumberFormat()): string {
  const { whole, fraction } = digitsOf(Math.round(minor));
  return `${minor < 0 ? '-' : ''}${joinNumber(whole, fraction, format)}`;
}

/** A quantity, rate or percentage: at most `maxDecimals`, trailing zeros dropped: 1234.5 → "1.234,5". */
export function formatNumber(
  value: number,
  maxDecimals = 2,
  format: NumberFormat = getNumberFormat(),
): string {
  const [whole = '0', fraction = ''] = Math.abs(value).toFixed(maxDecimals).split('.');
  const kept = fraction.replace(/0+$/, '');
  const negative = value < 0 && (whole !== '0' || kept !== '');
  return `${negative ? minus : ''}${joinNumber(whole, kept, format)}`;
}

/** Minor units as a plain decimal with a dot, whatever the number format: 1250 → "12.50". For files. */
export const minorToText = (minor: number): string => (minor / 100).toFixed(2);

/** Minor units as an editable field shows them: 1250 → "12,50", 120000 → "1200"; no thousands. */
export const minorToField = (minor: number, format: NumberFormat = getNumberFormat()): string =>
  toFieldText(minor % 100 === 0 ? String(minor / 100) : minorToText(minor), format);

/** A rate or quantity as an editable field shows it: 117.25 → "117,25". */
export const numberToField = (value: number, format: NumberFormat = getNumberFormat()): string =>
  toFieldText(String(value), format);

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
  if (left <= 0) return parts;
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
