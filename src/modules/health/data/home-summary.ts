import { useToday } from '@/hooks/use-today';
import type { HomeSummaryResult } from '@/utils/home-summary';

import { useRecentHealth } from './health-queries';
import { homeSummary } from '../domain/home-summary';

/** Health's widget on Home: today's workout and how the rings are doing. */
export function useHealthHomeSummary(): HomeSummaryResult {
  const today = useToday();
  const { data, isError } = useRecentHealth(today);
  if (data) return { status: 'success', summary: homeSummary(data, today) };
  return { status: isError ? 'error' : 'pending' };
}
