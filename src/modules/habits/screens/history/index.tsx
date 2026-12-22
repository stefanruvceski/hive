import { useState } from 'react';

import { SegmentedControl } from '@/components/ui/segmented-control';

import { HabitsMonth } from '../month';
import { HabitsYear } from '../year';

export type HistoryView = 'month' | 'year';

const views = [
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
] as const;

/** Everything that was done: the month, where past days can be fixed, and the year at a glance. */
export function HabitsHistory({ initialView = 'month' }: { initialView?: HistoryView }) {
  const [view, setView] = useState<HistoryView>(initialView);
  const switcher = (
    <SegmentedControl
      label="Show"
      options={views}
      value={view}
      onChange={setView}
      testID="habits-history-view"
    />
  );
  return view === 'month' ? (
    <HabitsMonth switcher={switcher} />
  ) : (
    <HabitsYear switcher={switcher} />
  );
}
