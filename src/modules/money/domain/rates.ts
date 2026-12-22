// Pure Money logic: which exchange rate applies. Tested in rates.test.ts.

import { baseCurrency } from '@/utils/amount';

import { addDays } from './dates';

export type RateRow = { currency: string; date: string; rate: number; source: 'nbs' | 'manual' };

/**
 * How old a rate may be before an entry nobody looks at (a recurring one) waits for a newer one, and
 * before the form warns. A week covers a weekend with a holiday on each side.
 */
export const maxRateAgeDays = 7;

/** The oldest day whose rate still counts as current for `date`. */
export const oldestRateDate = (date: string): string => addDays(date, -maxRateAgeDays);

/**
 * The rate to suggest for a currency on a date: the latest one on or before it (not before
 * `oldest`, when given). Base currency is 1.
 */
export function pickRate(
  rows: readonly RateRow[],
  currency: string,
  date: string,
  oldest = '',
): { rate: number; date: string; source: RateRow['source'] | 'base' } | null {
  if (currency === baseCurrency) return { rate: 1, date, source: 'base' };
  let best: RateRow | undefined;
  for (const row of rows) {
    if (row.currency !== currency || row.date > date || row.date < oldest) continue;
    if (!best || row.date > best.date) best = row;
  }
  return best ? { rate: best.rate, date: best.date, source: best.source } : null;
}

/** The most recent rate of each currency, for the Rates screen. */
export function latestRates(rows: readonly RateRow[]): RateRow[] {
  const latest = new Map<string, RateRow>();
  for (const row of rows) {
    const seen = latest.get(row.currency);
    if (!seen || row.date > seen.date) latest.set(row.currency, row);
  }
  return [...latest.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

export type SuggestedRate = {
  rate: number;
  /** The day the rate is from. */
  date: string;
  /** `typed`: by the user for this very day. `nbs`: the NBS rate of the day. `known`: an earlier one. */
  from: 'base' | 'typed' | 'nbs' | 'known';
  /** Too old to trust without a look. */
  stale: boolean;
};

/**
 * What the entry form fills in: a rate the user typed for that day wins, then the NBS rate, then the
 * latest one known.
 */
export function suggestRate(
  rows: readonly RateRow[],
  nbs: number | null,
  currency: string,
  date: string,
): SuggestedRate | null {
  if (currency === baseCurrency) return { rate: 1, date, from: 'base', stale: false };
  const picked = pickRate(rows, currency, date);
  if (picked?.date === date && picked.source === 'manual') {
    return { rate: picked.rate, date, from: 'typed', stale: false };
  }
  if (nbs !== null) return { rate: nbs, date, from: 'nbs', stale: false };
  if (!picked) return null;
  if (picked.date === date) return { rate: picked.rate, date, from: 'nbs', stale: false };
  return {
    rate: picked.rate,
    date: picked.date,
    from: 'known',
    stale: picked.date < oldestRateDate(date),
  };
}

/** The rate a bank really charged: what left the account in RSD, over the foreign amount. */
export const chargedRate = (amountMinor: number, chargedRsdMinor: number): number | null =>
  amountMinor > 0 && chargedRsdMinor > 0 ? chargedRsdMinor / amountMinor : null;

/** Every rate of a currency, newest first. */
export const rateHistory = (rows: readonly RateRow[], currency: string): RateRow[] =>
  rows.filter((row) => row.currency === currency).sort((a, b) => (a.date < b.date ? 1 : -1));
