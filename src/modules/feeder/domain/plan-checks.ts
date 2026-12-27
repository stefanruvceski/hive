// What the user should know before a schedule is sent, in words. Pure.
import { naturalList } from '@/utils/natural-list';

import { type DayOrder, runsOn, weekdayOf } from './day-order';
import { EVERY_DAY, isOn, mealHex, minutesOf, type RawMeal } from './meal-plan';
import { feedsAtAll, mostInADay, portionsLabel, timeOf } from './meals';

export type PlanWarning = {
  kind: 'no-food' | 'limit' | 'same-time' | 'soon' | 'twice-today' | 'missed-today';
  text: string;
};

/** A change this close to a meal's time may come before or after the feeder looks at it. */
const SOON_MIN = 5;

/** The meals only one of the two schedules has. */
function difference(before: readonly RawMeal[], after: readonly RawMeal[]) {
  const left = [...before];
  const added = after.filter((meal) => {
    const index = left.findIndex((old) => mealHex(old) === mealHex(meal));
    if (index >= 0) left.splice(index, 1);
    return index < 0;
  });
  return { removed: left, added };
}

const times = (meals: readonly RawMeal[]) => naturalList([...new Set(meals.map(timeOf))].sort());

export function planWarnings(input: {
  before: readonly RawMeal[];
  after: readonly RawMeal[];
  now: Date;
  order: DayOrder | null;
  dailyLimit: number | null;
}): PlanWarning[] {
  const { before, after, now, order, dailyLimit } = input;
  const warnings: PlanWarning[] = [];
  if (!feedsAtAll(after) && feedsAtAll(before)) {
    warnings.push({
      kind: 'no-food',
      text: 'No meal will be on. The cat gets no scheduled food until you turn one on.',
    });
  }

  const { removed, added } = difference(before, after);
  const most = mostInADay(after);
  if (dailyLimit !== null && most > dailyLimit && added.length > 0) {
    warnings.push({
      kind: 'limit',
      text: `That is ${portionsLabel(most)} in a day, more than your limit of ${dailyLimit}.`,
    });
  }

  const active = after.filter(isOn);
  const clashing = added.filter(
    (meal) =>
      isOn(meal) &&
      active.some(
        (other) =>
          other !== meal &&
          minutesOf(other) === minutesOf(meal) &&
          (other.days & meal.days & EVERY_DAY) !== 0,
      ),
  );
  if (clashing.length > 0) {
    warnings.push({
      kind: 'same-time',
      text: `There is more than one meal at ${times(clashing)}. One meal with more portions is safer.`,
    });
  }

  // A meal whose day is not known may be today's.
  const today = (meal: RawMeal) => isOn(meal) && runsOn(meal, weekdayOf(now), order) !== false;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const [gone, come] = [removed.filter(today), added.filter(today)];
  const soon = [...gone, ...come].filter((meal) => Math.abs(minutesOf(meal) - minutes) <= SOON_MIN);
  if (soon.length > 0) {
    warnings.push({
      kind: 'soon',
      text: `The meal at ${times(soon)} is about to run or just did. The change may come too late for it.`,
    });
  }
  const passed = (meal: RawMeal) => minutesOf(meal) <= minutes;
  const [ran, waiting] = [gone.filter(passed), gone.filter((meal) => !passed(meal))];
  const [late, ahead] = [come.filter(passed), come.filter((meal) => !passed(meal))];
  if (ran.length > 0 && ahead.length > waiting.length) {
    warnings.push({
      kind: 'twice-today',
      text: `The meal at ${times(ran)} already ran today, so today the cat is fed again at ${times(ahead)}.`,
    });
  }
  if (waiting.length > 0 && late.length > ran.length) {
    warnings.push({
      kind: 'missed-today',
      text: `${times(late)} has already passed, so the cat misses that meal today.`,
    });
  }
  return warnings;
}

/** Why a schedule can't be sent at all; null when it can. Only what was changed is looked at. */
export function planProblem(
  before: readonly RawMeal[],
  after: readonly RawMeal[],
  maxPortions: number,
): string | null {
  // Whether the feeder takes an empty list is not known, and it may read it as anything.
  if (after.length === 0) return 'The last meal can’t be deleted, only turned off.';
  const { added } = difference(before, after);
  if (added.some((meal) => meal.portions < 1 || meal.portions > maxPortions))
    return `A meal is 1 to ${maxPortions} portions.`;
  if (added.some((meal) => (meal.days & EVERY_DAY) === 0)) return 'Choose at least one day.';
  return null;
}
