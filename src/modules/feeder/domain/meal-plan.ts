// The feeder's schedule: base64 of 5 bytes for each meal (days, hour, minute, portions, on). Pure.
// Every byte is kept as it came, so a meal nobody touched goes back exactly as it was.

export type RawMeal = {
  /** One bit a day; which bit is Monday depends on the product (day-order.ts). */
  days: number;
  hour: number;
  minute: number;
  portions: number;
  /** 1 = on, 0 = off. */
  enabled: number;
};

const ENTRY = 5;

/** All seven days, whatever their order. */
export const EVERY_DAY = 0x7f;

const bytesOf = (meal: RawMeal) => [meal.days, meal.hour, meal.minute, meal.portions, meal.enabled];

/** Null for anything that is not a schedule: the app then says it can't read it and never writes. */
export function readPlan(base64: string | null): RawMeal[] | null {
  if (base64 === null) return null;
  let bytes: number[];
  try {
    bytes = [...atob(base64)].map((character) => character.charCodeAt(0));
  } catch {
    return null;
  }
  if (bytes.length % ENTRY !== 0) return null;
  const meals: RawMeal[] = [];
  for (let i = 0; i < bytes.length; i += ENTRY) {
    const [days = 0, hour = 0, minute = 0, portions = 0, enabled = 0] = bytes.slice(i, i + ENTRY);
    if (hour > 23 || minute > 59) return null;
    meals.push({ days, hour, minute, portions, enabled });
  }
  return meals;
}

export const writePlan = (meals: readonly RawMeal[]): string =>
  btoa(String.fromCharCode(...meals.flatMap(bytesOf)));

/** A meal's own bytes as hex: `7f071e0101`. */
export const mealHex = (meal: RawMeal): string =>
  bytesOf(meal)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

/**
 * The same meals, in any order: a feeder may sort them. Null (can't be read) is never the same as
 * anything.
 */
export function samePlan(a: readonly RawMeal[] | null, b: readonly RawMeal[] | null): boolean {
  if (a === null || b === null || a.length !== b.length) return false;
  const [left, right] = [a.map(mealHex).sort(), b.map(mealHex).sort()];
  return left.every((hex, index) => hex === right[index]);
}

/**
 * A name for each meal: the feeder gives none. What is in it, and which one it is among equal ones,
 * so it stays right when the feeder changes the order.
 */
export function mealIds(plan: readonly RawMeal[]): string[] {
  const seen = new Map<string, number>();
  return plan.map((meal) => {
    const hex = mealHex(meal);
    const count = seen.get(hex) ?? 0;
    seen.set(hex, count + 1);
    return `${hex}-${count}`;
  });
}

export const isMealId = (id: string): boolean => /^[0-9a-f]{10}-\d{1,2}$/.test(id);

export const isOn = (meal: RawMeal): boolean => meal.enabled !== 0;
export const isEveryDay = (meal: RawMeal): boolean => (meal.days & EVERY_DAY) === EVERY_DAY;
export const minutesOf = (meal: RawMeal): number => meal.hour * 60 + meal.minute;
