// Feeding by hand. Food can't be taken back, so a feeding is sent at most once and is never repeated
// by itself; when Hive does not know whether it arrived, it says so.
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ServiceError } from '@/lib/service-error';

import { feederKeys, refreshLocal } from './keys';
import { addLog, setLogResult } from './log';
import { type FeederStatus, readFeeder } from './status';
import { useLooking } from './status-queries';
import { sendCommand, TuyaError } from './tuya-client';
import { portionsLabel } from '../domain/meals';

/**
 * Reads the feeder before anything is sent to it. Hive can't see whether the phone has a connection,
 * so this is how it knows: when the question gets no answer, the command never leaves.
 */
export async function readBeforeSending(): Promise<FeederStatus> {
  let status: FeederStatus;
  try {
    status = await readFeeder();
  } catch (error) {
    if (error instanceof TuyaError && !error.signIn) {
      throw new TuyaError(`${error.message} Nothing was sent.`, 'refused', error.code);
    }
    throw error;
  }
  if (!status.online) throw new ServiceError('The feeder is offline. Nothing was sent.');
  return status;
}

export type Fed = {
  logId: string;
  portions: number;
  /** `unknown`: it may have arrived. */
  state: 'sent' | 'unknown';
  /** What the feeder reported last before it. */
  reportBefore: number | null;
};

/** The feeding on its way: a second one, from any screen, gets the same answer. */
let feeding: Promise<Fed> | null = null;

async function feed(portions: number): Promise<Fed> {
  const status = await readBeforeSending();
  if (!Number.isInteger(portions) || portions < 1 || portions > status.maxPortions) {
    throw new ServiceError(`This feeder gives 1 to ${status.maxPortions} portions at a time.`);
  }
  // Noted before it is sent: if Hive is closed halfway, the history still says it may have happened.
  const logId = addLog({
    kind: 'feed',
    result: 'unknown',
    portions,
    note: `Fed ${portionsLabel(portions)}`,
  });
  const fed = { logId, portions, reportBefore: status.report };
  try {
    await sendCommand({ code: 'manual_feed', value: portions });
  } catch (error) {
    if (error instanceof TuyaError && (error.problem === 'refused' || error.signIn)) {
      setLogResult(logId, 'failed');
      throw error;
    }
    if (error instanceof TuyaError) return { ...fed, state: 'unknown' };
    throw error;
  }
  setLogResult(logId, 'sent');
  return { ...fed, state: 'sent' };
}

function feedOnce(portions: number): Promise<Fed> {
  feeding ??= feed(portions).finally(() => {
    feeding = null;
  });
  return feeding;
}

export function useFeedNow() {
  const queryClient = useQueryClient();
  return useMutation({
    // Never paused, so never sent later by itself.
    networkMode: 'always',
    retry: false,
    mutationFn: feedOnce,
    onSettled: () => refreshLocal(queryClient),
  });
}

export type FeedPhase = 'waiting' | 'feeding' | 'finished' | 'reported';

const WATCH_EVERY_MS = 2000;
/** Half a minute. */
const WATCH_READS = 15;

type Watched = Pick<Fed, 'logId' | 'portions' | 'reportBefore'>;

const watchQuery = ({ logId, portions, reportBefore }: Watched) =>
  queryOptions({
    queryKey: feederKeys.watch(logId, portions, reportBefore),
    queryFn: async ({ client, queryKey }): Promise<FeedPhase> => {
      const before = client.getQueryData<FeedPhase>(queryKey);
      const status = await readFeeder();
      await refreshLocal(client);
      // Only a number that changed to this one tells: the same may be from an older feeding.
      if (status.report === portions && status.report !== reportBefore) return 'reported';
      if (status.activity === 'feeding') return 'feeding';
      return before === 'feeding' || before === 'finished' ? 'finished' : 'waiting';
    },
    networkMode: 'online',
    retry: false,
    staleTime: Infinity,
    refetchInterval: ({ state }) =>
      state.data === 'reported' || state.dataUpdateCount + state.errorUpdateCount >= WATCH_READS
        ? false
        : WATCH_EVERY_MS,
  });

const nothing: Watched = { logId: '', portions: 0, reportBefore: null };

/** What the feeder shows after a feeding, for half a minute while the user looks. */
export function useWatchFeeding(fed: Fed | null) {
  const looking = useLooking();
  return useQuery({ ...watchQuery(fed ?? nothing), enabled: fed !== null && looking });
}
