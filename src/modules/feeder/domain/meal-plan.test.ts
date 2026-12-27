import {
  isMealId,
  mealHex,
  mealIds,
  type RawMeal,
  readPlan,
  samePlan,
  writePlan,
} from './meal-plan';

// Made up: 07:30 one portion every day, 12:00 two portions one day, 18:45 twelve portions, off.
const sample = 'fwceAQEBDAACAUASLQwA';
const meals: RawMeal[] = [
  { days: 0x7f, hour: 7, minute: 30, portions: 1, enabled: 1 },
  { days: 0x01, hour: 12, minute: 0, portions: 2, enabled: 1 },
  { days: 0x40, hour: 18, minute: 45, portions: 12, enabled: 0 },
];

describe('the schedule', () => {
  it('is read and written byte for byte', () => {
    expect(readPlan(sample)).toEqual(meals);
    expect(writePlan(meals)).toBe(sample);
  });

  it('keeps bytes it does not know', () => {
    const odd = [{ days: 0xff, hour: 7, minute: 30, portions: 0, enabled: 3 }];
    expect(readPlan(writePlan(odd))).toEqual(odd);
  });

  it('tells no meals from a schedule it can not read', () => {
    expect(readPlan('')).toEqual([]);
    expect(writePlan([])).toBe('');
    expect(readPlan(null)).toBeNull();
    expect(readPlan('fwUy')).toBeNull(); // 3 bytes
    expect(readPlan('***')).toBeNull();
    expect(readPlan(writePlan([{ ...meals[0]!, hour: 24 }]))).toBeNull();
    expect(readPlan(writePlan([{ ...meals[0]!, minute: 60 }]))).toBeNull();
  });
});

describe('samePlan', () => {
  it('does not mind the order, only the meals', () => {
    expect(samePlan(meals, [...meals].reverse())).toBe(true);
    expect(samePlan(meals, meals.slice(1))).toBe(false);
    expect(samePlan(meals, [...meals.slice(1), { ...meals[0]!, portions: 2 }])).toBe(false);
    expect(samePlan([], [])).toBe(true);
    expect(samePlan(null, null)).toBe(false);
  });
});

describe('mealIds', () => {
  it('names equal meals apart and does not depend on the order', () => {
    const twice = [meals[0]!, meals[1]!, meals[0]!];
    expect(mealIds(twice)).toEqual(['7f071e0101-0', '010c000201-0', '7f071e0101-1']);
    expect(new Set(mealIds([...twice].reverse()))).toEqual(new Set(mealIds(twice)));
    expect(mealIds(twice).every(isMealId)).toBe(true);
    expect(mealHex(meals[2]!)).toBe('40122d0c00');
  });

  it.each(['', '7f071e0101', '7F071E0101-0', '../settings', '7f071e0101-0;'])(
    'refuses %s from a link',
    (id) => {
      expect(isMealId(id)).toBe(false);
    },
  );
});
