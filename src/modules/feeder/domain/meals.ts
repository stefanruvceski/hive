// What a schedule means on a day: which meals run, which is next, how much food it is. Pure.
// Meal times are the feeder's clock; they are compared with the phone's, so "in 2 h" is right while
// the phone is in the feeder's time zone.

import { toIsoDate } from '@/utils/format-date';
import { isoToDate } from '@/utils/iso-date';
import { countLabel } from '@/utils/plural';
import { formatTime } from '@/utils/time';

import { type DayOrder, runsOn, weekdayOf } from './day-order';
import { EVERY_DAY, isOn, minutesOf, type RawMeal } from './meal-plan';

export const timeOf = (meal: RawMeal): string => formatTime(meal.hour, meal.minute);
export const portionsLabel = (portions: number): string => countLabel(portions, 'portion');

/** The moment a meal's time comes on a day, on the phone's clock. */
export function momentOf(date: string, meal: Pick<RawMeal, 'hour' | 'minute'>): Date {
  const moment = isoToDate(date);
  moment.setHours(meal.hour, meal.minute, 0, 0);
  return moment;
}

export function dayAfter(date: string, days = 1): string {
  const next = isoToDate(date);
  next.setDate(next.getDate() + days);
  return toIsoDate(next);
}

const byTime = (a: RawMeal, b: RawMeal) => minutesOf(a) - minutesOf(b);

/** The meals that are on and run on a day, by time. One whose day is not known is left out. */
export const mealsOn = (
  plan: readonly RawMeal[],
  date: string,
  order: DayOrder | null,
): RawMeal[] => {
  const weekday = weekdayOf(isoToDate(date));
  return plan.filter((meal) => isOn(meal) && runsOn(meal, weekday, order) === true).sort(byTime);
};

/** Whether the schedule has meals whose days Hive can't tell. */
export const hasUnknownDays = (plan: readonly RawMeal[], order: DayOrder | null): boolean =>
  plan.some((meal) => isOn(meal) && runsOn(meal, 0, order) === null);

export const portionsOf = (meals: readonly RawMeal[]): number =>
  meals.reduce((sum, meal) => sum + meal.portions, 0);

export type NextMeal = { meal: RawMeal; date: string; at: Date };

/** The next meal within a week and a day. */
export function nextMeal(
  plan: readonly RawMeal[],
  now: Date,
  order: DayOrder | null,
): NextMeal | null {
  const today = toIsoDate(now);
  for (let ahead = 0; ahead <= 7; ahead += 1) {
    const date = dayAfter(today, ahead);
    for (const meal of mealsOn(plan, date, order)) {
      const at = momentOf(date, meal);
      if (at > now) return { meal, date, at };
    }
  }
  return null;
}

const dayBits = [0, 1, 2, 3, 4, 5, 6].map((bit) => 1 << bit);

/** The portions of each of the seven days, in the feeder's own order: no weekday is needed. */
const dailyPortions = (plan: readonly RawMeal[]): number[] =>
  dayBits.map((bit) => portionsOf(plan.filter((meal) => isOn(meal) && (meal.days & bit) !== 0)));

/** The most portions the schedule gives on one day. */
export const mostInADay = (plan: readonly RawMeal[]): number => Math.max(...dailyPortions(plan));

/** Portions a day on average over a week. */
export const averageADay = (plan: readonly RawMeal[]): number =>
  dailyPortions(plan).reduce((sum, portions) => sum + portions, 0) / dayBits.length;

/** Whether anything in the schedule feeds the cat. */
export const feedsAtAll = (plan: readonly RawMeal[]): boolean =>
  plan.some((meal) => isOn(meal) && meal.portions > 0 && (meal.days & EVERY_DAY) !== 0);

const MINUTE = 60_000;

/** "in 25 min", "in 3 h 10 min", "in 2 days" */
export function countdown(at: Date, now: Date): string {
  const minutes = Math.max(0, Math.ceil((at.getTime() - now.getTime()) / MINUTE));
  if (minutes === 0) return 'now';
  if (minutes < 60) return `in ${minutes} min`;
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  if (hours < 24) return rest === 0 ? `in ${hours} h` : `in ${hours} h ${rest} min`;
  return `in ${countLabel(Math.round(hours / 24), 'day')}`;
}
