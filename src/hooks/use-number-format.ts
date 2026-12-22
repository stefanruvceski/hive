import { useSyncExternalStore } from 'react';

import { getNumberFormat, type NumberFormat, subscribeNumberFormat } from '@/utils/number-format';

/** The number format chosen in Settings; redraws the component when it changes. */
export function useNumberFormat(): NumberFormat {
  return useSyncExternalStore(subscribeNumberFormat, getNumberFormat, getNumberFormat);
}
