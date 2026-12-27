import { dayOrderOf } from './day-order';
import {
  averageADay,
  countdown,
  feedsAtAll,
  hasUnknownDays,
  mealsOn,
  mostInADay,
  nextMeal,
  timeOf,
} from './meals';
import { meal, MONDAY, sundayProduct, TUESDAY } from './test-data';

const order = dayOrderOf(sundayProduct);
// Monday 28 December 2026.
const monday = '2026-12-28';
const at = (time: string, date = monday) => new Date(`${date}T${time}:00`);

const plan = [
  meal('18:00', 2),
  meal('07:30', 1),
  meal('12:00', 3, { days: MONDAY }),
  meal('22:00', 9, { enabled: 0 }),
];

describe('the meals of a day', () => {
  it('are the ones that are on and run that day, by time', () => {
    expect(mealsOn(plan, monday, order).map(timeOf)).toEqual(['07:30', '12:00', '18:00']);
    expect(mealsOn(plan, '2026-12-29', order).map(timeOf)).toEqual(['07:30', '18:00']);
  });

  it('leave out one whose day is not known, and say so', () => {
    expect(mealsOn(plan, monday, null).map(timeOf)).toEqual(['07:30', '18:00']);
    expect(hasUnknownDays(plan, null)).toBe(true);
    expect(hasUnknownDays(plan, order)).toBe(false);
    expect(hasUnknownDays([meal('08:00'), meal('09:00', 1, { days: 1, enabled: 0 })], null)).toBe(
      false,
    );
  });
});

describe('the next meal', () => {
  const next = (time: string, date = monday) => nextMeal(plan, at(time, date), order);

  it('is later today, or tomorrow', () => {
    expect(next('07:29')).toMatchObject({ date: monday, meal: { hour: 7 } });
    expect(next('07:30')).toMatchObject({ date: monday, meal: { hour: 12 } });
    expect(next('18:00')).toMatchObject({ date: '2026-12-29', meal: { hour: 7 } });
    expect(next('23:30', '2026-12-31')).toMatchObject({ date: '2027-01-01' });
  });

  it('can be a week away, or not there at all', () => {
    const weekly = [meal('12:00', 1, { days: MONDAY })];
    expect(nextMeal(weekly, at('12:01'), order)).toMatchObject({ date: '2027-01-04' });
    expect(nextMeal([], at('12:00'), order)).toBeNull();
    expect(nextMeal([meal('08:00', 1, { enabled: 0 })], at('07:00'), order)).toBeNull();
  });

  it('keeps its clock time across both clock changes', () => {
    // The clocks go forward on 28 March 2027 and back on 25 October 2026 (Belgrade).
    const early = [meal('07:30')];
    const spring = nextMeal(early, at('20:00', '2027-03-27'), order);
    expect(spring?.at.getHours()).toBe(7);
    expect(countdown(spring!.at, at('20:00', '2027-03-27'))).toBe('in 10 h 30 min');
    const autumn = nextMeal(early, at('20:00', '2026-10-24'), order);
    expect(autumn?.at.getHours()).toBe(7);
    expect(countdown(autumn!.at, at('20:00', '2026-10-24'))).toBe('in 12 h 30 min');
  });
});

describe('how much food it is', () => {
  it('counts each day on its own, without knowing which is which', () => {
    expect(mostInADay(plan)).toBe(6);
    expect(averageADay(plan)).toBeCloseTo((6 + 6 * 3) / 7);
    expect(mostInADay([meal('08:00', 2, { days: MONDAY }), meal('08:00', 3, { days: TUESDAY })])).toBe(3); // prettier-ignore
    expect(mostInADay([])).toBe(0);
  });

  it('knows a schedule that feeds nobody', () => {
    expect(feedsAtAll(plan)).toBe(true);
    expect(feedsAtAll([meal('08:00', 1, { enabled: 0 })])).toBe(false);
    expect(feedsAtAll([meal('08:00', 1, { days: 0 })])).toBe(false);
    expect(feedsAtAll([meal('08:00', 0)])).toBe(false);
    expect(feedsAtAll([])).toBe(false);
  });
});

it.each([
  ['12:00', 'now'],
  ['12:25', 'in 25 min'],
  ['14:00', 'in 2 h'],
  ['15:10', 'in 3 h 10 min'],
])('counts down to %s as "%s"', (time, text) => {
  expect(countdown(at(time), at('12:00'))).toBe(text);
});
