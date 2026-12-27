// Changes for one day: skip a meal, give another amount, add one. Pure.
//
// Hive runs when it is opened, and in the background only if the user wants that and Android agrees.
// So a change has to be safe if Hive never runs again. A skipped meal is therefore not turned off:
// it only loses that one weekday, and at worst the cat misses it once a week. The feeder keeps no
// trace of what was changed, so Hive does, and puts the meal back only when the feeder still has
// exactly what Hive left there.
import { isoToDate } from '@/utils/iso-date';

import { bitOf, type DayOrder, weekdayOf } from './day-order';
import { EVERY_DAY, mealHex, type RawMeal } from './meal-plan';
import { momentOf, timeOf } from './meals';
import { turned } from './plan-edits';

export type Override = {
  id: string;
  kind: 'skip' | 'portions' | 'extra';
  /** The day it is for (`YYYY-MM-DD`) and the meal's time (`HH:MM`). */
  date: string;
  time: string;
  /** The meal without any one-day change; null for an extra meal. */
  original: RawMeal | null;
  /** The entry for this day only; null for a skip. */
  temporary: RawMeal | null;
};

/** The feeder's clock may be a little behind the phone's. */
const GRACE_MS = 10 * 60_000;

const bitFor = (date: string, order: DayOrder) => bitOf(weekdayOf(isoToDate(date)), order);
const sameMeal = (a: RawMeal, b: RawMeal) => mealHex(a) === mealHex(b);

/** The moment after which it no longer matters. */
export const endOf = (override: Pick<Override, 'date' | 'time'>): Date => {
  const [hour = 0, minute = 0] = override.time.split(':').map(Number);
  return new Date(momentOf(override.date, { hour, minute }).getTime() + GRACE_MS);
};

/** For one-day changes Hive did not put back, because the feeder no longer had what Hive left. */
export const lostText = (lost: readonly Override[]): string =>
  `The ${lost.map(overrideTime).join(', ')} meal was changed elsewhere, so Hive left it as it is. Look at the schedule.`;

/**
 * What the feeder has in place of a meal while some of its days are taken out. Without any day left
 * it is turned off instead: a feeder may read "no day" as "once".
 */
function held(original: RawMeal, dates: readonly string[], order: DayOrder): RawMeal {
  const days = dates.reduce((left, date) => left & ~bitFor(date, order), original.days);
  return (days & EVERY_DAY) === 0 ? turned(original, false) : { ...original, days };
}

/** Whether skipping that day leaves the meal no other one: it then stays off until Hive is opened. */
export const isOnlyDay = (meal: RawMeal, date: string, order: DayOrder): boolean =>
  (meal.days & EVERY_DAY & ~bitFor(date, order)) === 0;

/** The one-day changes of a meal, found by the meal as it was. */
const changesOf = (overrides: readonly Override[], original: RawMeal) =>
  overrides.filter((other) => other.original !== null && sameMeal(other.original, original));

const datesOf = (overrides: readonly Override[]) => overrides.map(({ date }) => date);

export type ShownMeal = {
  /** Its place in the plan. */
  index: number;
  /** As the feeder has it now. */
  raw: RawMeal;
  /** As it is without one-day changes. */
  meal: RawMeal;
  changes: Override[];
  /** This entry is only for one day. */
  temporary: Override | null;
};

/** The schedule as the user thinks of it: one row a meal, with what is different for a day. */
export function shownMeals(
  plan: readonly RawMeal[],
  overrides: readonly Override[],
  order: DayOrder | null,
): ShownMeal[] {
  const rows: ShownMeal[] = plan.map((raw, index) => ({
    index,
    raw,
    meal: raw,
    changes: [],
    temporary: null,
  }));
  if (order === null) return rows;
  const claim = (wanted: RawMeal) =>
    rows.find((row) => !row.temporary && row.changes.length === 0 && sameMeal(row.raw, wanted));
  const seen = new Set<string>();
  for (const override of overrides) {
    if (override.temporary) {
      const row = claim(override.temporary);
      if (row) row.temporary = override;
    }
    const { original } = override;
    if (!original || seen.has(mealHex(original))) continue;
    seen.add(mealHex(original));
    const changes = changesOf(overrides, original);
    const row = claim(held(original, datesOf(changes), order));
    if (row) Object.assign(row, { meal: original, changes });
  }
  return rows;
}

const replaceOne = (plan: readonly RawMeal[], old: RawMeal, next: RawMeal): RawMeal[] | null => {
  const index = plan.findIndex((meal) => sameMeal(meal, old));
  return index < 0 ? null : plan.map((meal, i) => (i === index ? next : meal));
};
const removeOne = (plan: readonly RawMeal[], old: RawMeal): RawMeal[] | null => {
  const index = plan.findIndex((meal) => sameMeal(meal, old));
  return index < 0 ? null : plan.filter((_, i) => i !== index);
};

/**
 * The plan with one more change for a day. Null when the meal is not in it as expected (it was
 * changed in the Tuya app), or already has a change that day.
 */
export function withOverride(
  plan: readonly RawMeal[],
  overrides: readonly Override[],
  added: Override,
  order: DayOrder,
): RawMeal[] | null {
  let next: RawMeal[] | null = [...plan];
  const { original, temporary } = added;
  if (original) {
    const before = changesOf(overrides, original);
    if (before.some(({ date }) => date === added.date)) return null;
    const dates = datesOf(before);
    next = replaceOne(
      next,
      held(original, dates, order),
      held(original, [...dates, added.date], order),
    );
  }
  return next && temporary ? [...next, temporary] : next;
}

/** An entry that runs on one day of the week only. */
export const onlyOn = (
  date: string,
  meal: Pick<RawMeal, 'hour' | 'minute' | 'portions'>,
  order: DayOrder,
): RawMeal => ({
  hour: meal.hour,
  minute: meal.minute,
  portions: meal.portions,
  days: bitFor(date, order),
  enabled: 1,
});

export type PutBack = {
  /** The plan to send; null when the feeder needs no change. */
  next: RawMeal[] | null;
  /** Over: put back by `next`, or found already as it should be. */
  done: Override[];
  /** The meal is no longer as Hive left it, so it stays as it is and the user is told. */
  lost: Override[];
};

/** Ends some of the changes: `ending` says which, by default the ones whose time has passed. */
export function putBack(
  plan: readonly RawMeal[],
  overrides: readonly Override[],
  now: Date,
  order: DayOrder,
  ending: (override: Override) => boolean = (override) => endOf(override) <= now,
): PutBack {
  const result: PutBack = { next: null, done: [], lost: [] };
  let next: RawMeal[] = [...plan];
  const seen = new Set<string>();
  for (const override of overrides.filter(ending)) {
    // The entry for the day only: if it is gone, nothing is left of it anyway.
    if (override.temporary) next = removeOne(next, override.temporary) ?? next;
    const { original } = override;
    if (!original) {
      result.done.push(override);
      continue;
    }
    if (seen.has(mealHex(original))) continue;
    seen.add(mealHex(original));
    const all = changesOf(overrides, original);
    const [over, staying] = [all.filter(ending), all.filter((other) => !ending(other))];
    const wanted = held(original, datesOf(staying), order);
    const put = replaceOne(next, held(original, datesOf(all), order), wanted);
    if (put) next = put;
    // Not there as Hive left it. As it should be already (a change that never arrived) is fine.
    const fine = put !== null || next.some((meal) => sameMeal(meal, wanted));
    result[fine ? 'done' : 'lost'].push(...over);
  }
  const changed = next.length !== plan.length || next.some((meal, index) => meal !== plan[index]);
  return { ...result, next: changed ? next : null };
}

/** The schedule without any one-day change, for a tool that changes all of it. */
export const plainPlan = (
  plan: readonly RawMeal[],
  overrides: readonly Override[],
  order: DayOrder | null,
): RawMeal[] =>
  order === null
    ? [...plan]
    : (putBack(plan, overrides, new Date(0), order, () => true).next ?? [...plan]);

/** "Skipped today", "3 portions tomorrow" */
export function overrideLabel(override: Override, dayName: string): string {
  if (override.kind === 'skip') return `Skipped ${dayName}`;
  const portions = override.temporary?.portions ?? 0;
  return `${portions} ${portions === 1 ? 'portion' : 'portions'} ${dayName}`;
}

export const overrideTime = (override: Override): string =>
  override.original ? timeOf(override.original) : override.time;
