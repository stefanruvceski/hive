import { dayOrderOf } from './day-order';
import { type RawMeal, writePlan } from './meal-plan';
import { mostInADay, timeOf } from './meals';
import {
  addMeal,
  changeFood,
  copyDay,
  pausePlan,
  removeMeal,
  replaceMeal,
  resumePlan,
  shiftAll,
  shifted,
  spreadEvenly,
} from './plan-edits';
import { meal, MONDAY, sundayProduct, TUESDAY } from './test-data';

const order = dayOrderOf(sundayProduct)!;
const plan = [meal('07:30', 1), meal('12:00', 2, { enabled: 3 }), meal('18:00', 2)];
const portions = (list: readonly RawMeal[] | null) => list?.map((entry) => entry.portions);

describe('a change to one meal', () => {
  it('leaves the others the very same', () => {
    const next = replaceMeal(plan, 0, meal('08:00', 1));
    expect(next[1]).toBe(plan[1]);
    expect(next[2]).toBe(plan[2]);
    expect(removeMeal(plan, 1)).toEqual([plan[0], plan[2]]);
    expect(addMeal(plan, meal('22:00')).slice(0, 3)).toEqual(plan);
    expect(writePlan(replaceMeal(plan, 1, plan[1]!))).toBe(writePlan(plan));
  });

  it('does not move a meal to another day', () => {
    expect(timeOf(shifted(meal('07:45'), 30)!)).toBe('08:15');
    expect(timeOf(shifted(meal('00:15'), -15)!)).toBe('00:00');
    expect(shifted(meal('00:10'), -15)).toBeNull();
    expect(shifted(meal('23:30'), 30)).toBeNull();
    expect(shiftAll(plan, 60)?.map(timeOf)).toEqual(['08:30', '13:00', '19:00']);
    expect(shiftAll(plan, 6 * 60)).toBeNull();
  });
});

describe('more or less food', () => {
  it('goes to the smallest meal and comes from the largest', () => {
    expect(portions(changeFood(plan, 1, 12))).toEqual([2, 2, 2]);
    expect(portions(changeFood(plan, 2, 12))).toEqual([3, 2, 2]);
    expect(portions(changeFood(plan, -1, 12))).toEqual([1, 1, 2]);
    expect(mostInADay(changeFood(plan, 4, 12)!)).toBe(mostInADay(plan) + 4);
  });

  it('never leaves a meal empty or asks for more than the feeder gives', () => {
    expect(changeFood(plan, -3, 12)).toBeNull();
    expect(changeFood([meal('08:00', 12)], 1, 12)).toBeNull();
    expect(changeFood([], 1, 12)).toBeNull();
  });

  it('leaves meals that are off alone', () => {
    const next = changeFood([meal('08:00'), meal('09:00', 5, { enabled: 0 })], 1, 12);
    expect(portions(next)).toEqual([2, 5]);
  });

  it('changes weekdays and the weekend each by the same', () => {
    const week = [meal('08:00', 1, { days: 0x7c }), meal('10:00', 3, { days: 0x03 })];
    expect(portions(changeFood(week, 1, 12))).toEqual([2, 4]);
    // Days that overlap, or a day without food: "every day" has no clear meaning.
    expect(changeFood([meal('08:00', 1, { days: 0x7c }), meal('9:00', 1, { days: 0x07 })], 1, 12)).toBeNull(); // prettier-ignore
    expect(changeFood([meal('08:00', 1, { days: 0x7c })], 1, 12)).toBeNull();
  });
});

describe('spreading food over the day', () => {
  const spread = (over: object) =>
    spreadEvenly({ portions: 7, meals: 3, from: 7 * 60, to: 19 * 60, ...over }, 12);

  it('keeps both ends and gives the first meals what is left over', () => {
    const next = spread({});
    expect(next?.map(timeOf)).toEqual(['07:00', '13:00', '19:00']);
    expect(portions(next)).toEqual([3, 2, 2]);
    expect(spread({ meals: 4, portions: 4, to: 17 * 60 + 1 })?.map(timeOf)).toEqual([
      '07:00',
      '10:20',
      '13:40',
      '17:01',
    ]);
    expect(spread({ meals: 1 })?.map(timeOf)).toEqual(['07:00']);
  });

  it('refuses what can not be done', () => {
    expect(spread({ portions: 2 })).toBeNull();
    expect(spread({ portions: 40 })).toBeNull();
    expect(spread({ to: 7 * 60 + 5 })).toBeNull();
    expect(spread({ to: 24 * 60 })).toBeNull();
    expect(spread({ meals: 0 })).toBeNull();
  });
});

it('copies a day onto others', () => {
  const week = [
    meal('07:00', 1),
    meal('12:00', 2, { days: MONDAY }),
    meal('15:00', 3, { days: TUESDAY }),
  ];
  const next = copyDay(week, 0, [1], order);
  // 12:00 now runs on both days; 15:00 had only Tuesday, so it is gone.
  expect(next).toEqual([week[0], { ...week[1], days: MONDAY | TUESDAY }]);
  expect(next[0]).toBe(week[0]);
  expect(copyDay(week, 0, [0], order)).toEqual(week);
});

describe('pause and resume', () => {
  const before = [
    meal('07:30'),
    meal('12:00', 2, { enabled: 0 }),
    meal('18:00', 2, { enabled: 3 }),
  ];

  it('brings back exactly what was on', () => {
    const paused = pausePlan(before);
    expect(paused.map((entry) => entry.enabled)).toEqual([0, 0, 0]);
    expect(resumePlan(paused, before)).toEqual(before);
    expect(resumePlan([...paused].reverse(), before)).toEqual([...before].reverse());
  });

  it('does not turn on a meal that was changed meanwhile', () => {
    const [first, ...rest] = pausePlan(before);
    const changed = [{ ...first!, portions: 5 }, ...rest];
    expect(resumePlan(changed, before)[0]).toEqual({ ...first, portions: 5 });
  });
});
