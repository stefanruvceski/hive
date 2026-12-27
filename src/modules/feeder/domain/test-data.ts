// Made-up meals for the tests; nobody's real schedule.
import { EVERY_DAY, type RawMeal } from './meal-plan';

export const meal = (time: string, portions = 1, over: Partial<RawMeal> = {}): RawMeal => {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  return { days: EVERY_DAY, hour, minute, portions, enabled: 1, ...over };
};

/** A product whose bit 0 is Sunday and bit 6 Monday. */
export const sundayProduct = 'xprj7uglkr2bfrab';
/** Its Monday and Tuesday. */
export const MONDAY = 0x40;
export const TUESDAY = 0x20;
