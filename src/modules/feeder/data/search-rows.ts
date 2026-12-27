import { getDb } from '@/lib/db/client';
import { searchableText, type SearchRow } from '@/utils/app-search';

import { feederPresets } from './schema';
import { storedStatus } from './status';
import { dayOrderOf, daysLabel } from '../domain/day-order';
import { readPlan, mealIds, isOn } from '../domain/meal-plan';
import { mostInADay, portionsLabel, timeOf } from '../domain/meals';

/** Meals and presets, for the search across apps. */
export function feederSearchRows(): SearchRow[] {
  const status = storedStatus();
  const plan = readPlan(status?.plan ?? null) ?? [];
  const order = dayOrderOf(status?.productId ?? '');
  const ids = mealIds(plan);
  return [
    ...plan.map((meal, index): SearchRow => {
      const detail = [portionsLabel(meal.portions), daysLabel(meal, order), ...(isOn(meal) ? [] : ['off'])].join(' · '); // prettier-ignore
      return {
        id: `meal-${ids[index]}`,
        title: `${timeOf(meal)} meal`,
        detail,
        date: '',
        href: '/feeder/schedule',
        text: searchableText([`${timeOf(meal)} meal`, detail, 'feeder']),
      };
    }),
    ...getDb()
      .select()
      .from(feederPresets)
      .all()
      .map((preset): SearchRow => ({
        id: `preset-${preset.id}`,
        title: preset.name,
        detail: `Preset, ${portionsLabel(mostInADay(readPlan(preset.plan) ?? []))} a day`,
        date: '',
        href: '/feeder/schedule',
        text: searchableText([preset.name, 'feeder preset']),
      })),
  ];
}
