import { useState } from 'react';

import { SegmentedControl } from '@/components/ui/segmented-control';
import { useToday } from '@/hooks/use-today';

import { MonthView } from './components/month-view';
import { YearView } from './components/year-view';
import { useCategories, useEntries, useItems } from '../../data/queries';
import { isMonth, monthBounds, monthLabel, monthOf, shiftMonth } from '../../domain/dates';
import type { Labels } from '../../domain/labels';
import { outlookMonths, yearSeries } from '../../domain/overview';
import { categoryLabel, inView } from '../../domain/owners';
import { Gate } from '../components/gate';
import { MoneyScreen } from '../components/money-screen';
import { Stepper } from '../components/stepper';
import { useMoneyView } from '../components/use-money-view';
import { ViewChips } from '../components/view-chips';

const modes = [
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
] as const;

/** Where the money went (month) and how the year moved (year), for the open view. */
export function MoneyOverview({ startMonth }: { startMonth?: string }) {
  const today = useToday();
  const current = monthOf(today);
  const [mode, setMode] = useState<'month' | 'year'>('month');
  const [month, setMonth] = useState(startMonth && isMonth(startMonth) ? startMonth : current);
  const year = Number(month.slice(0, 4));
  const range =
    mode === 'month'
      ? // The months before are what this one is compared with.
        {
          from: monthBounds(shiftMonth(month, -outlookMonths)).from,
          to: monthBounds(month).to,
        }
      : { from: `${year}-01-01`, to: `${year}-12-31` };
  const entries = useEntries(range);
  const items = useItems(range);
  const categories = useCategories();
  const scope = useMoneyView();
  const mine = (entries.data ?? []).filter((entry) => inView(entry, scope.view));
  const labels: Labels = {
    categories: new Map(
      (categories.data ?? []).map((c) => [c.id, categoryLabel(c, scope.view === 'all')]),
    ),
    businesses: new Map(scope.businesses.map((b) => [b.id, b.name])),
    split: new Set((items.data ?? []).map((item) => item.entryId)),
  };

  const step = mode === 'month' ? 1 : 12;
  const canGoOn = mode === 'month' ? month < current : year < Number(current.slice(0, 4));
  // A year on from a later month of last year would be in the future: stop at the current month.
  const next = () => {
    const wanted = shiftMonth(month, step);
    setMonth(wanted > current ? current : wanted);
  };

  return (
    <MoneyScreen id="money-overview" title="Overview">
      <ViewChips view={scope.view} businesses={scope.live} onChange={scope.setView} />
      <SegmentedControl
        options={modes}
        value={mode}
        onChange={setMode}
        label="Period"
        testID="money-overview-mode"
      />
      <Stepper
        label={mode === 'month' ? monthLabel(month) : String(year)}
        unit={mode}
        onPrevious={() => setMonth(shiftMonth(month, -step))}
        onNext={canGoOn ? next : undefined}
        idPrefix="money-overview"
      />
      <Gate queries={[entries, items, categories, ...scope.queries]} id="money-overview">
        {mode === 'month' ? (
          <MonthView
            entries={mine}
            items={items.data ?? []}
            month={month}
            today={today}
            labels={labels}
          />
        ) : (
          <YearView
            bars={yearSeries(mine, year)}
            onMonth={(picked) => {
              setMonth(picked);
              setMode('month');
            }}
          />
        )}
      </Gate>
    </MoneyScreen>
  );
}
