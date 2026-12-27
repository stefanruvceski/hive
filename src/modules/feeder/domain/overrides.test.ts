import { dayOrderOf } from './day-order';
import type { RawMeal } from './meal-plan';
import {
  endOf,
  isOnlyDay,
  onlyOn,
  type Override,
  plainPlan,
  putBack,
  shownMeals,
  withOverride,
} from './overrides';
import { meal, MONDAY, sundayProduct, TUESDAY } from './test-data';

const order = dayOrderOf(sundayProduct)!;
const monday = '2026-12-28';
const tuesday = '2026-12-29';
const at = (time: string, date = monday) => new Date(`${date}T${time}:00`);

const breakfast = meal('07:30', 1);
const dinner = meal('18:00', 2);
const plan = [breakfast, dinner];

let id = 0;
const skip = (original: RawMeal, date: string): Override => ({
  id: `skip-${(id += 1)}`,
  kind: 'skip',
  date,
  time: original === breakfast ? '07:30' : '18:00',
  original,
  temporary: null,
});
const apply = (from: readonly RawMeal[], overrides: Override[]) =>
  overrides.reduce<RawMeal[]>(
    (now, override, index) => {
      const next = withOverride(now, overrides.slice(0, index), override, order);
      if (!next) throw new Error('not applied');
      return next;
    },
    [...from],
  );

describe('skipping a meal', () => {
  const change = skip(breakfast, monday);
  const skipped = apply(plan, [change]);

  it('takes out only that weekday, so it still runs on the others for ever', () => {
    expect(skipped).toEqual([{ ...breakfast, days: 0x7f & ~MONDAY }, dinner]);
    expect(skipped[1]).toBe(dinner);
  });

  it('is put back once the meal’s time is well over, not before', () => {
    expect(endOf(change)).toEqual(at('07:40'));
    expect(putBack(skipped, [change], at('07:39'), order)).toEqual({ next: null, done: [], lost: [] }); // prettier-ignore
    const back = putBack(skipped, [change], at('07:40'), order);
    expect(back).toEqual({ next: plan, done: [change], lost: [] });
    // Days later, too.
    expect(putBack(skipped, [change], at('09:00', '2027-01-09'), order).next).toEqual(plan);
  });

  it('is not put back twice', () => {
    expect(putBack(plan, [change], at('08:00'), order)).toEqual({
      next: null,
      done: [change],
      lost: [],
    });
  });

  it('leaves the feeder alone when the meal was changed in the Tuya app', () => {
    const elsewhere = [{ ...skipped[0]!, portions: 3 }, dinner];
    expect(putBack(elsewhere, [change], at('08:00'), order)).toEqual({
      next: null,
      done: [],
      lost: [change],
    });
  });

  it('works for two days of the same meal, each put back in its turn', () => {
    const both = [change, skip(breakfast, tuesday)];
    const twice = apply(plan, both);
    expect(twice[0]?.days).toBe(0x7f & ~MONDAY & ~TUESDAY);
    expect(withOverride(twice, both, skip(breakfast, tuesday), order)).toBeNull();

    const first = putBack(twice, both, at('12:00'), order);
    expect(first.next?.[0]?.days).toBe(0x7f & ~TUESDAY);
    expect(first.done).toEqual([change]);
    const second = putBack(first.next!, both.slice(1), at('12:00', tuesday), order);
    expect(second.next).toEqual(plan);
  });

  it('turns off a meal that has only this day, and turns it on again', () => {
    const weekly = meal('18:00', 2, { days: MONDAY });
    expect(isOnlyDay(weekly, monday, order)).toBe(true);
    expect(isOnlyDay(breakfast, monday, order)).toBe(false);
    const only = skip(weekly, monday);
    const off = apply([weekly], [only]);
    expect(off).toEqual([{ ...weekly, enabled: 0 }]);
    expect(putBack(off, [only], at('19:00'), order).next).toEqual([weekly]);
  });
});

describe('another amount, or an extra meal, for a day', () => {
  const other: Override = {
    id: 'other',
    kind: 'portions',
    date: monday,
    time: '18:00',
    original: dinner,
    temporary: onlyOn(monday, { ...dinner, portions: 5 }, order),
  };
  const extra: Override = {
    id: 'extra',
    kind: 'extra',
    date: monday,
    time: '21:00',
    original: null,
    temporary: onlyOn(monday, { hour: 21, minute: 0, portions: 1 }, order),
  };

  it('gives that day its own entry and takes it away again', () => {
    const changed = apply(plan, [other, extra]);
    expect(changed).toEqual([
      breakfast,
      { ...dinner, days: 0x7f & ~MONDAY },
      { ...dinner, days: MONDAY, portions: 5 },
      { days: MONDAY, hour: 21, minute: 0, portions: 1, enabled: 1 },
    ]);
    const evening = putBack(changed, [other, extra], at('20:00'), order);
    expect(evening.done).toEqual([other]);
    expect(evening.next).toEqual([breakfast, dinner, extra.temporary]);
    expect(putBack(evening.next!, [extra], at('22:00'), order).next).toEqual(plan);
  });

  it('is fine when the extra entry is gone already', () => {
    expect(putBack(plan, [extra], at('22:00'), order)).toEqual({
      next: null,
      done: [extra],
      lost: [],
    });
  });

  it('is shown on the meal it belongs to', () => {
    const changed = apply(plan, [other, extra]);
    const rows = shownMeals(changed, [other, extra], order);
    expect(rows.map(({ meal: shown }) => shown)).toEqual([breakfast, dinner, other.temporary, extra.temporary]); // prettier-ignore
    expect(rows.map(({ changes }) => changes.length)).toEqual([0, 1, 0, 0]);
    expect(rows.map(({ temporary }) => temporary?.id)).toEqual([undefined, undefined, 'other', 'extra']); // prettier-ignore
    expect(shownMeals(changed, [], null).every((row) => row.meal === row.raw)).toBe(true);
  });

  it('is left out when a tool changes the whole schedule', () => {
    expect(plainPlan(apply(plan, [other, extra]), [other, extra], order)).toEqual(plan);
    expect(plainPlan(plan, [], null)).toEqual(plan);
  });
});

it('takes the right day over midnight and both clock changes', () => {
  // Sunday 28 March 2027 and Sunday 25 October 2026 (Belgrade).
  for (const date of ['2027-03-28', '2026-10-25']) {
    const change = skip(breakfast, date);
    const skipped = apply(plan, [change]);
    expect(skipped[0]?.days).toBe(0x7f & ~0x01);
    expect(endOf(change)).toEqual(new Date(`${date}T07:40:00`));
    expect(putBack(skipped, [change], new Date(`${date}T07:39:00`), order).next).toBeNull();
    expect(putBack(skipped, [change], new Date(`${date}T07:41:00`), order).next).toEqual(plan);
  }
  const late = meal('23:55');
  const change: Override = { ...skip(late, monday), time: '23:55' };
  const skipped = apply([late], [change]);
  expect(putBack(skipped, [change], at('00:04', tuesday), order).next).toBeNull();
  expect(putBack(skipped, [change], at('00:05', tuesday), order).next).toEqual([late]);
});
