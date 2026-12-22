// How numbers are written: the Serbian way (1.234,56) or the English one (1,234.56). One choice for
// the whole app, kept outside React like the date format so pure formatters can read it.
// Tested in number-format.test.ts.

export type NumberFormat = 'sr' | 'en';

export const defaultNumberFormat: NumberFormat = 'sr';

const separators: Record<NumberFormat, { group: string; decimal: string }> = {
  sr: { group: '.', decimal: ',' },
  en: { group: ',', decimal: '.' },
};

let current: NumberFormat = defaultNumberFormat;
const listeners = new Set<() => void>();

/** The format in use. Components that stay mounted while it changes use `useNumberFormat()`. */
export const getNumberFormat = (): NumberFormat => current;

/** Set from the saved setting (AppearanceGate), before any screen draws a number. */
export function setAppNumberFormat(format: NumberFormat): void {
  if (format === current) return;
  current = format;
  for (const listener of listeners) listener();
}

export function subscribeNumberFormat(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Digits with thousands separators: "1234567" → "1.234.567". */
export const groupDigits = (digits: string, format: NumberFormat = current): string =>
  digits.replace(/\B(?=(\d{3})+(?!\d))/g, separators[format].group);

/** "1234" and "50" → "1.234,50"; no fraction, no separator. */
export const joinNumber = (
  whole: string,
  fraction: string,
  format: NumberFormat = current,
): string =>
  groupDigits(whole, format) + (fraction ? `${separators[format].decimal}${fraction}` : '');

/** A plain dot decimal ("12.5") as the text a number field shows: "12,5", no thousands. */
export const toFieldText = (plain: string, format: NumberFormat = current): string =>
  plain.replace('.', separators[format].decimal);
