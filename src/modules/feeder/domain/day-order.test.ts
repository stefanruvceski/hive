import { dayOrderOf, daysByte, daysLabel, runsOn, weekdayOf, weekdaysOf } from './day-order';
import { type RawMeal, readPlan } from './meal-plan';

const mondayFirst = dayOrderOf('wfkzyy0evslzsmoi')!;
const sundayFirst = dayOrderOf('xprj7uglkr2bfrab')!;
const meal = (days: number): RawMeal => ({ days, hour: 8, minute: 0, portions: 1, enabled: 1 });

describe('day order', () => {
  it('is opposite on the two known feeders', () => {
    expect(weekdaysOf(0x01, mondayFirst)).toEqual([0]);
    expect(weekdaysOf(0x40, mondayFirst)).toEqual([6]);
    expect(weekdaysOf(0x01, sundayFirst)).toEqual([6]);
    expect(weekdaysOf(0x02, sundayFirst)).toEqual([5]);
    expect(weekdaysOf(0x40, sundayFirst)).toEqual([0]);
  });

  it.each([mondayFirst, sundayFirst])('goes there and back', (...order) => {
    for (const days of [[0], [0, 1, 2, 3, 4], [5, 6], [0, 1, 2, 3, 4, 5, 6]]) {
      expect(weekdaysOf(daysByte(days, order), order)).toEqual(days);
    }
  });

  it('is the one measured on the maintainer’s feeder', () => {
    // Two switched-off meals made in the Tuya app: Monday 11:11 and Tuesday 11:12.
    const measured = dayOrderOf('ydh1rntzefr5jath');
    const [monday, tuesday] = readPlan(btoa('\x40\x0b\x0b\x01\x00\x20\x0b\x0c\x01\x00')) ?? [];
    expect(measured && monday && daysLabel(monday, measured)).toBe('Mon');
    expect(measured && tuesday && daysLabel(tuesday, measured)).toBe('Tue');
    expect(measured && weekdaysOf(0x01, measured)).toEqual([6]);
  });

  it('is not guessed for a product nobody checked', () => {
    expect(dayOrderOf('something-else')).toBeNull();
    expect(dayOrderOf('constructor')).toBeNull();
    expect(runsOn(meal(0x01), 0, null)).toBeNull();
    expect(runsOn(meal(0x7f), 0, null)).toBe(true);
    expect(runsOn(meal(0), 0, null)).toBe(false);
    expect(daysLabel(meal(0x01), null)).toBe('Some days');
  });

  it('keeps the bit that has no day', () => {
    expect(daysByte([0], mondayFirst, 0xff)).toBe(0x81);
  });

  it('names the days', () => {
    expect(daysLabel(meal(0x7f), null)).toBe('Every day');
    expect(daysLabel(meal(0x1f), mondayFirst)).toBe('Weekdays');
    expect(daysLabel(meal(0x03), sundayFirst)).toBe('Weekend');
    expect(daysLabel(meal(0x05), mondayFirst)).toBe('Mon, Wed');
    expect(daysLabel(meal(0), mondayFirst)).toBe('No day');
  });

  it('starts the week on Monday', () => {
    expect(weekdayOf(new Date(2026, 11, 28, 0, 5))).toBe(0);
    expect(weekdayOf(new Date(2026, 11, 27, 23, 55))).toBe(6);
  });
});
