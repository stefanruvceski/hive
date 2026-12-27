import type { HomeSummaryResult } from '@/utils/home-summary';

import { useFeederSettings } from './settings-queries';
import { useFeederStatus } from './status-queries';
import { useMinute } from '../components/use-minute';
import { dayOrderOf } from '../domain/day-order';
import { feederHomeSummary } from '../domain/home-summary';

/** The feeder's widget on Home: from the last known state, never from the network. */
export function useFeederHomeSummary(): HomeSummaryResult {
  const status = useFeederStatus();
  const settings = useFeederSettings();
  const now = useMinute();
  if (status.data !== undefined && settings.data) {
    const order = dayOrderOf(status.data?.productId ?? '');
    return {
      status: 'success',
      summary: feederHomeSummary(status.data, settings.data.paused, order, now),
    };
  }
  return { status: status.isError || settings.isError ? 'error' : 'pending' };
}
