import { showSnackbar } from '@/components/ui/snackbar';
import { newId } from '@/utils/ids';
import { isoToDate } from '@/utils/iso-date';

import { ask } from './ask';
import type { Applied, useApplyPlan } from './use-apply-plan';
import type { Feeder } from './use-feeder';
import { requestNoticePermission } from '../data/reminder-notifications';
import { longWeekdayNames, weekdayOf } from '../domain/day-order';
import type { RawMeal } from '../domain/meal-plan';
import { dayAfter, portionsLabel, timeOf } from '../domain/meals';
import { isOnlyDay, onlyOn, type Override, withOverride } from '../domain/overrides';

type Apply = ReturnType<typeof useApplyPlan>['apply'];

/** "today", "tomorrow", "on Monday" */
export function dayName(date: string, today: string): string {
  if (date === today) return 'today';
  if (date === dayAfter(today)) return 'tomorrow';
  return `on ${longWeekdayNames[weekdayOf(isoToDate(date))]}`;
}

const moved = () =>
  showSnackbar({
    message: 'That meal already has a change for that day, or it was changed elsewhere.',
    tone: 'error',
  });

/** Sends the changes for a day one on top of the other, in one schedule. */
async function applyAll(
  feeder: Feeder,
  apply: Apply,
  overrides: readonly Override[],
  note: string,
): Promise<Applied> {
  const { plan, order } = feeder;
  if (!plan || !order) return 'failed';
  let next: RawMeal[] = plan;
  const known = [...feeder.overrides];
  for (const override of overrides) {
    const changed = withOverride(next, known, override, order);
    if (!changed) {
      moved();
      return 'failed';
    }
    next = changed;
    known.push(override);
  }
  // So the phone can ask to be opened when the meal has to come back.
  await requestNoticePermission().catch(() => false);
  return apply({ next, note, starts: overrides });
}

const weekly = (date: string) =>
  `Hive puts it back when you open it after that. If you don’t open Hive for a week, the change repeats next ${longWeekdayNames[weekdayOf(isoToDate(date))]}.`;

/** Skips meals on one day, after a question. `quiet` when the user has just been asked. */
export async function skipMeals(
  feeder: Feeder,
  apply: Apply,
  meals: readonly RawMeal[],
  date: string,
  today: string,
  quiet = false,
): Promise<Applied> {
  const { order } = feeder;
  if (!order || meals.length === 0) return 'failed';
  const times = meals.map(timeOf).join(', ');
  const day = dayName(date, today);
  const only = meals.some((meal) => isOnlyDay(meal, date, order));
  const text = only
    ? `${times} runs on no other day, so it stays off until you open Hive after that.`
    : weekly(date);
  if (!quiet && !(await ask(`Skip ${times} ${day}?`, text, 'Skip'))) return 'cancelled';
  return applyAll(
    feeder,
    apply,
    meals.map((meal) => ({
      id: newId(),
      kind: 'skip',
      date,
      time: timeOf(meal),
      original: meal,
      temporary: null,
    })),
    `Skipped ${times} ${day === 'today' || day === 'tomorrow' ? `for ${date}` : day}`,
  );
}

/** Another amount for one meal on one day. */
export function changePortions(
  feeder: Feeder,
  apply: Apply,
  meal: RawMeal,
  portions: number,
  date: string,
): Promise<Applied> {
  const { order } = feeder;
  if (!order) return Promise.resolve('failed');
  const override: Override = {
    id: newId(),
    kind: 'portions',
    date,
    time: timeOf(meal),
    original: meal,
    temporary: onlyOn(date, { ...meal, portions }, order),
  };
  return applyAll(
    feeder,
    apply,
    [override],
    `${timeOf(meal)}: ${portionsLabel(portions)} on ${date}`,
  );
}

/** One more meal, on one day only. */
export function addForDay(
  feeder: Feeder,
  apply: Apply,
  meal: Pick<RawMeal, 'hour' | 'minute' | 'portions'>,
  date: string,
): Promise<Applied> {
  const { order } = feeder;
  if (!order) return Promise.resolve('failed');
  const temporary = onlyOn(date, meal, order);
  const override: Override = {
    id: newId(),
    kind: 'extra',
    date,
    time: timeOf(temporary),
    original: null,
    temporary,
  };
  return applyAll(
    feeder,
    apply,
    [override],
    `Extra meal at ${timeOf(temporary)} on ${date}, ${portionsLabel(meal.portions)}`,
  );
}

export const oneDayHint = weekly;
