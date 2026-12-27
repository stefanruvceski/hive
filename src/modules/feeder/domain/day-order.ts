// Which bit of a meal's days is Monday. Two feeders with the same 5-byte format disagree, and
// guessing wrong feeds the cat on the wrong days, so a product that is not listed stays in "every
// day" mode: nothing that depends on a weekday is shown or written for it. Pure.
import { EVERY_DAY, isEveryDay, type RawMeal } from './meal-plan';

/** 0 = Monday … 6 = Sunday. */
export type Weekday = number;
/** The weekday of bit 0, 1, … 6. */
export type DayOrder = readonly Weekday[];

const mondayFirst: DayOrder = [0, 1, 2, 3, 4, 5, 6];
const sundayFirst: DayOrder = [6, 5, 4, 3, 2, 1, 0];

/**
 * By product ID. The first two are from Home Assistant's tuya-device-handlers. The third was read on
 * the feeder itself (2026-12-27): Monday 0x40 and Tuesday 0x20; the other days follow from the same
 * order as the second one's.
 */
const orders: Readonly<Record<string, DayOrder>> = {
  wfkzyy0evslzsmoi: mondayFirst,
  xprj7uglkr2bfrab: sundayFirst,
  ydh1rntzefr5jath: sundayFirst,
};

export const dayOrderOf = (productId: string): DayOrder | null =>
  Object.hasOwn(orders, productId) ? (orders[productId] ?? null) : null;

export const weekdayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const longWeekdayNames = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

/** The weekday of a moment, on the phone's clock. */
export const weekdayOf = (date: Date): Weekday => (date.getDay() + 6) % 7;

export const bitOf = (weekday: Weekday, order: DayOrder): number => 1 << order.indexOf(weekday);

/** The weekdays of a day byte, Monday first. */
export const weekdaysOf = (days: number, order: DayOrder): Weekday[] =>
  mondayFirst.filter((weekday) => (days & bitOf(weekday, order)) !== 0);

/** The day byte for some weekdays; the eighth bit of `before` means nothing known and is kept. */
export const daysByte = (weekdays: readonly Weekday[], order: DayOrder, before = 0): number =>
  weekdays.reduce((days, weekday) => days | bitOf(weekday, order), before & ~EVERY_DAY);

/** Whether a meal runs on a weekday; null when the product's order is not known. */
export function runsOn(meal: RawMeal, weekday: Weekday, order: DayOrder | null): boolean | null {
  if (isEveryDay(meal)) return true;
  if ((meal.days & EVERY_DAY) === 0) return false;
  return order === null ? null : (meal.days & bitOf(weekday, order)) !== 0;
}

const same = (a: readonly number[], b: readonly number[]) => a.join() === b.join();

/** "Every day", "Weekdays", "Mon, Wed"; "Some days" when the order is not known. */
export function daysLabel(meal: RawMeal, order: DayOrder | null): string {
  if (isEveryDay(meal)) return 'Every day';
  if ((meal.days & EVERY_DAY) === 0) return 'No day';
  if (order === null) return 'Some days';
  const weekdays = weekdaysOf(meal.days, order);
  if (same(weekdays, [0, 1, 2, 3, 4])) return 'Weekdays';
  if (same(weekdays, [5, 6])) return 'Weekend';
  return weekdays.map((weekday) => weekdayNames[weekday]).join(', ');
}
