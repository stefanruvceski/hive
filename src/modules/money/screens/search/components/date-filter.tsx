import { useState } from 'react';

import { monthBounds, monthOf, shiftMonth } from '../../../domain/dates';
import { DateField } from '../../components/date-field';
import { Chips } from '../../components/fields';

export type DateRange = { from: string; to: string };

type Preset = 'any' | 'month' | 'last-month' | 'year' | 'custom';

const presets = [
  { value: 'any', label: 'Any time' },
  { value: 'month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'year', label: 'This year' },
  { value: 'custom', label: 'Pick dates' },
] as const;

const rangeOf = (preset: Exclude<Preset, 'any' | 'custom'>, today: string): DateRange => {
  if (preset === 'month') return monthBounds(monthOf(today));
  if (preset === 'last-month') return monthBounds(shiftMonth(monthOf(today), -1));
  const year = today.slice(0, 4);
  return { from: `${year}-01-01`, to: `${year}-12-31` };
};

type Props = {
  from: string | null;
  to: string | null;
  today: string;
  onChange: (range: DateRange | null) => void;
};

/** The dates to search in: a ready-made range, or two days from the calendar. */
export function DateFilter({ from, to, today, onChange }: Props) {
  const [picking, setPicking] = useState(false);
  const matching = (['month', 'last-month', 'year'] as const).find((preset) => {
    const range = rangeOf(preset, today);
    return range.from === from && range.to === to;
  });
  const preset: Preset =
    from === null || to === null ? 'any' : picking ? 'custom' : (matching ?? 'custom');

  const choose = (next: Preset) => {
    setPicking(next === 'custom');
    if (next === 'any') return onChange(null);
    if (next !== 'custom') return onChange(rangeOf(next, today));
    if (from === null || to === null)
      onChange({ from: monthBounds(monthOf(today)).from, to: today });
  };

  return (
    <>
      <Chips<Preset>
        options={presets}
        value={preset}
        onChange={choose}
        label="Dates"
        idPrefix="money-search-dates"
      />
      {preset === 'custom' && from !== null && to !== null ? (
        <>
          <DateField
            label="From"
            value={from}
            // The two days never cross: moving one past the other takes it along.
            onChange={(day) => onChange({ from: day, to: day > to ? day : to })}
            testID="money-search-from"
          />
          <DateField
            label="To"
            value={to}
            onChange={(day) => onChange({ from: day < from ? day : from, to: day })}
            testID="money-search-to"
          />
        </>
      ) : null}
    </>
  );
}
