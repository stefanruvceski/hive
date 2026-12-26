import { useQueryClient } from '@tanstack/react-query';

import { healthDataQuery, useSetPrefs } from '../data/health-queries';
import type { Prefs } from '../domain/prefs';

/**
 * Changes a setting from what it is at the moment of the tap. Every change reads Health again, so
 * the next quick tap on "+" often comes before the new number is drawn; counted from the number on
 * the screen, it would be lost.
 */
export function useChangePrefs() {
  const queryClient = useQueryClient();
  const set = useSetPrefs();
  return (change: (prefs: Prefs) => Partial<Prefs>) => {
    const data = queryClient.getQueryData(healthDataQuery().queryKey);
    if (data) set.mutate(change(data.prefs));
  };
}
