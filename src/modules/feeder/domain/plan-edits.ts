// Every change to a schedule, as a new list. Pure. The feeder has no "add" or "delete": Hive always
// sends the whole list, so there is never a moment when a meal is missing. Meals that are not
// touched stay the very same, byte for byte.
import { bitOf, type DayOrder, type Weekday } from './day-order';
import { EVERY_DAY, isEveryDay, isOn, minutesOf, type RawMeal } from './meal-plan';

const DAY = 24 * 60;

export const addMeal = (plan: readonly RawMeal[], meal: RawMeal): RawMeal[] => [...plan, meal];

export const replaceMeal = (plan: readonly RawMeal[], index: number, meal: RawMeal): RawMeal[] =>
  plan.map((old, i) => (i === index ? meal : old));

export const removeMeal = (plan: readonly RawMeal[], index: number): RawMeal[] =>
  plan.filter((_, i) => i !== index);

export const turned = (meal: RawMeal, on: boolean): RawMeal => ({ ...meal, enabled: on ? 1 : 0 });

/** A meal later (or earlier); null when that would be another day. */
export function shifted(meal: RawMeal, minutes: number): RawMeal | null {
  const at = minutesOf(meal) + minutes;
  if (at < 0 || at >= DAY) return null;
  return { ...meal, hour: Math.floor(at / 60), minute: at % 60 };
}

/** Every meal later (or earlier); null when one would fall on another day. */
export function shiftAll(plan: readonly RawMeal[], minutes: number): RawMeal[] | null {
  const moved = plan.map((meal) => shifted(meal, minutes));
  return moved.every((meal) => meal !== null) ? moved : null;
}

/**
 * `change` portions more (or less) on every day, one at a time: more goes to the smallest meal, less
 * comes from the largest. Null when the meals can't take it, or when the days of the meals overlap
 * so that "every day" has no clear meaning.
 */
export function changeFood(
  plan: readonly RawMeal[],
  change: number,
  maxPortions: number,
): RawMeal[] | null {
  const active = plan.filter(isOn);
  const daily = active.some(isEveryDay);
  const groups = daily
    ? [EVERY_DAY]
    : [...new Set(active.map((meal) => meal.days & EVERY_DAY))].filter((days) => days !== 0);
  const covered = groups.reduce((all, days) => all | days, 0);
  const overlap = groups.some((a, i) => groups.some((b, j) => i < j && (a & b) !== 0));
  if (covered !== EVERY_DAY || overlap) return null;

  const next = plan.map((meal) => ({ ...meal }));
  for (const days of groups) {
    const meals = next.filter((meal) => isOn(meal) && (meal.days & EVERY_DAY) === days);
    for (let step = 0; step < Math.abs(change); step += 1) {
      const target = meals
        .filter((meal) => (change > 0 ? meal.portions < maxPortions : meal.portions > 1))
        .reduce<RawMeal | null>(
          (best, meal) =>
            best === null ||
            (change > 0 ? meal.portions < best.portions : meal.portions > best.portions)
              ? meal
              : best,
          null,
        );
      if (!target) return null;
      target.portions += Math.sign(change);
    }
  }
  return next.map((meal, index) => {
    const old = plan[index];
    return old && old.portions === meal.portions ? old : meal;
  });
}

const STEP = 5;

/**
 * `portions` a day in `meals` meals between two times, both included; the first meals get what is
 * left over. Times are on five minutes. Null when it can't be done.
 */
export function spreadEvenly(
  wish: { portions: number; meals: number; from: number; to: number },
  maxPortions: number,
): RawMeal[] | null {
  const { portions, meals, from, to } = wish;
  if (meals < 1 || portions < meals || Math.ceil(portions / meals) > maxPortions) return null;
  if (from < 0 || to >= DAY || (meals > 1 && to - from < (meals - 1) * STEP)) return null;
  const gap = meals === 1 ? 0 : (to - from) / (meals - 1);
  return Array.from({ length: meals }, (_, i) => {
    const exact = from + gap * i;
    // The two ends stay where the user put them.
    const at = i === 0 ? from : i === meals - 1 ? to : Math.round(exact / STEP) * STEP;
    return {
      days: EVERY_DAY,
      hour: Math.floor(at / 60),
      minute: at % 60,
      portions: Math.floor(portions / meals) + (i < portions % meals ? 1 : 0),
      enabled: 1,
    };
  });
}

/** Makes other days like one day. A meal left without any day goes. */
export function copyDay(
  plan: readonly RawMeal[],
  from: Weekday,
  to: readonly Weekday[],
  order: DayOrder,
): RawMeal[] {
  const source = bitOf(from, order);
  const targets = to.reduce((bits, weekday) => bits | bitOf(weekday, order), 0) & ~source;
  return plan
    .map((meal) => {
      const days = (meal.days & source) !== 0 ? meal.days | targets : meal.days & ~targets;
      return days === meal.days ? meal : { ...meal, days };
    })
    .filter((meal, index) => (meal.days & EVERY_DAY) !== 0 || meal === plan[index]);
}

export const pausePlan = (plan: readonly RawMeal[]): RawMeal[] =>
  plan.map((meal) => (isOn(meal) ? turned(meal, false) : meal));

/** Turns on again what was on before the pause; meals added or changed meanwhile stay as they are. */
export function resumePlan(plan: readonly RawMeal[], before: readonly RawMeal[]): RawMeal[] {
  const waiting = before.filter(isOn);
  const same = (a: RawMeal, b: RawMeal) =>
    a.days === b.days && minutesOf(a) === minutesOf(b) && a.portions === b.portions;
  return plan.map((meal) => {
    if (isOn(meal)) return meal;
    const index = waiting.findIndex((old) => same(old, meal));
    if (index < 0) return meal;
    const [old] = waiting.splice(index, 1);
    return old ?? meal;
  });
}
