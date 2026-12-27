import { dayOrderOf } from './day-order';
import type { RawMeal } from './meal-plan';
import { planProblem, planWarnings } from './plan-checks';
import { pausePlan, removeMeal, replaceMeal, shiftAll } from './plan-edits';
import { meal, MONDAY, sundayProduct, TUESDAY } from './test-data';

const order = dayOrderOf(sundayProduct);
const plan = [meal('07:30', 1), meal('18:00', 2)];

/** What is said on Monday at `time`. */
const said = (after: readonly RawMeal[], time = '12:00', over: object = {}) =>
  planWarnings({
    before: plan,
    after,
    now: new Date(`2026-12-28T${time}:00`),
    order,
    dailyLimit: null,
    ...over,
  });
const kinds = (...args: Parameters<typeof said>) => said(...args).map(({ kind }) => kind);

it('says nothing about a change that is safe', () => {
  expect(kinds([...plan, meal('22:00')])).toEqual([]);
  expect(kinds([...plan, meal('09:00')])).toEqual([]);
  expect(kinds(plan)).toEqual([]);
  expect(kinds(removeMeal(plan, 0))).toEqual([]);
});

it('says when the cat gets no scheduled food', () => {
  expect(said(pausePlan(plan))[0]).toMatchObject({
    kind: 'no-food',
    text: expect.stringContaining('no scheduled food'),
  });
  expect(kinds([], '12:00', { before: [] })).toEqual([]);
});

it('names the total over the daily limit, at the fullest day', () => {
  const after = [...plan, meal('22:00', 3)];
  expect(said(after, '12:00', { dailyLimit: 5 })).toEqual([
    { kind: 'limit', text: 'That is 6 portions in a day, more than your limit of 5.' },
  ]);
  expect(kinds(after, '12:00', { dailyLimit: 6 })).toEqual([]);
  // Less food than before is never too much.
  expect(kinds(removeMeal(plan, 0), '12:00', { dailyLimit: 1 })).toEqual([]);
});

it('says when two meals are at the same time, on the same day only', () => {
  expect(said([...plan, meal('18:00')])[0]?.text).toContain('more than one meal at 18:00');
  expect(kinds([...plan, meal('18:00', 1, { enabled: 0 })])).toEqual([]);
  const week = [meal('08:00', 1, { days: MONDAY })];
  expect(kinds([...week, meal('08:00', 1, { days: TUESDAY })], '12:00', { before: week })).toEqual(
    [],
  );
});

describe('close to a meal, or after it', () => {
  it('says when the change may come too late', () => {
    expect(kinds(replaceMeal(plan, 1, meal('18:00', 3)), '17:56')).toEqual(['soon']);
    expect(kinds(replaceMeal(plan, 1, meal('18:00', 3)), '18:05')).toEqual(['soon']);
    expect(kinds(replaceMeal(plan, 1, meal('18:00', 3)), '18:06')).toEqual([]);
    expect(kinds([...plan, meal('12:04')])).toEqual(['soon']);
  });

  it('says when a meal that already ran would run again today', () => {
    expect(said(replaceMeal(plan, 0, meal('13:00')))).toEqual([
      { kind: 'twice-today', text: expect.stringMatching(/07:30 already ran.*again at 13:00/) },
    ]);
    // 12:30 -> all an hour later at 13:15: the morning is over, 18:00 becomes 19:00.
    expect(kinds(shiftAll(plan, 60)!)).toEqual([]);
    expect(kinds(shiftAll(plan, 60)!, '08:00')).toEqual(['twice-today']);
  });

  it('says when moving a meal back makes the cat miss it today', () => {
    expect(said(replaceMeal(plan, 1, meal('11:00', 2)))).toEqual([
      { kind: 'missed-today', text: expect.stringContaining('11:00 has already passed') },
    ]);
  });

  it('counts a meal whose day is not known as today’s', () => {
    const before = [meal('12:02', 1, { days: MONDAY })];
    const after = [meal('12:02', 2, { days: MONDAY })];
    expect(kinds(after, '12:00', { before, order: null })).toEqual(['soon']);
    const tuesday = { before: [meal('12:02', 1, { days: TUESDAY })], order };
    expect(kinds([meal('12:02', 2, { days: TUESDAY })], '12:00', tuesday)).toEqual([]);
  });
});

describe('planProblem', () => {
  it('refuses an empty list, a meal without portions or days, and more than the feeder gives', () => {
    expect(planProblem(plan, [], 12)).toMatch(/only turned off/);
    expect(planProblem(plan, [meal('08:00', 0)], 12)).toBe('A meal is 1 to 12 portions.');
    expect(planProblem(plan, [meal('08:00', 13)], 12)).toBe('A meal is 1 to 12 portions.');
    expect(planProblem(plan, [meal('08:00', 1, { days: 0x80 })], 12)).toMatch(/one day/);
    expect(planProblem(plan, [...plan, meal('08:00', 12)], 12)).toBeNull();
  });

  it('does not stand in the way because of a meal nobody touched', () => {
    const odd = meal('03:00', 40);
    expect(planProblem([odd], [odd, meal('08:00')], 12)).toBeNull();
  });
});
