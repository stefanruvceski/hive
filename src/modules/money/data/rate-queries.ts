import { queryOptions, useQuery } from '@tanstack/react-query';
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';

import { getNbsRate } from './fx-client';
import { moneyKeys } from './queries';
import { moneyRates } from './schema';
import { failureText, type NbsResult } from '../domain/fx';

/**
 * Keeps an NBS rate for offline use and for recurring rules, as the rate of `date`: it replaces an
 * earlier NBS one and never a rate typed by hand. A day still to come has no rate of its own (the
 * answer was today's), so nothing is kept for it.
 */
function keepRate(currency: string, date: string, today: string, rate: number) {
  if (date > today) return;
  getDb()
    .insert(moneyRates)
    .values({ currency, date, rate, source: 'nbs' })
    .onConflictDoUpdate({
      target: [moneyRates.currency, moneyRates.date],
      set: { rate },
      setWhere: eq(moneyRates.source, 'nbs'),
    })
    .run();
}

async function fetchAndKeep(currency: string, date: string, today: string): Promise<NbsResult> {
  const result = await getNbsRate(currency, date, today);
  if (result.rate !== null) keepRate(currency, date, today, result.rate);
  return result;
}

/** Gets and keeps the rate of a day; false when it could not be had. */
export const storeNbsRate = async (
  currency: string,
  date: string,
  today: string,
): Promise<boolean> => (await fetchAndKeep(currency, date, today)).rate !== null;

export const nbsRateQuery = (currency: string, date: string, today: string) =>
  queryOptions({
    queryKey: [...moneyKeys.rates(), 'nbs', currency, date, today] as const,
    queryFn: async () => {
      const { rate, failure, detail } = await fetchAndKeep(currency, date, today);
      // Thrown, not returned: a failure kept as an answer would never be asked for again.
      if (rate === null) throw new Error(failureText(failure, currency, detail));
      return rate;
    },
    networkMode: 'online',
    retry: false,
    staleTime: Infinity,
  });

/**
 * The NBS rate for a foreign currency on a day; idle for RSD or an incomplete date. `failure` says
 * why there is none ("no connection to the rate service", …) so the screen can tell the user, and
 * `retry` asks again.
 */
export function useNbsRate(currency: string | null, date: string, today: string) {
  const query = useQuery({
    ...nbsRateQuery(currency ?? '', date, today),
    enabled: currency !== null,
  });
  // With no network the request is paused, not failed.
  const offline = query.fetchStatus === 'paused' && query.data === undefined;
  return {
    data: query.data,
    failure: query.error?.message ?? (offline ? failureText('network', '', null) : null),
    isFetching: query.isFetching,
    retry: () => void query.refetch(),
  };
}
