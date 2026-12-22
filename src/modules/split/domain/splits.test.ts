import {
  allocate,
  converted,
  type ExpenseLike,
  groupAmount,
  peopleOn,
  problem,
  shares,
  total,
} from './splits';

const expense = (over: Partial<ExpenseLike> = {}): ExpenseLike & { title: string } => ({
  title: 'Dinner',
  amount: 10_000,
  rate: 1,
  method: 'equal',
  paidBy: { a: 10_000 },
  values: {},
  items: [],
  ...over,
});

describe('allocate', () => {
  it('always adds up to the total', () => {
    const parts = allocate(100, [
      ['a', 1],
      ['b', 1],
      ['c', 1],
    ]);
    expect(parts).toEqual({ a: 34, b: 33, c: 33 });
    expect(total(parts)).toBe(100);
  });

  it('gives the leftover to the biggest fraction', () => {
    expect(
      allocate(1000, [
        ['a', 1],
        ['b', 2],
      ]),
    ).toEqual({ a: 333, b: 667 });
  });

  it('skips zero weights and handles nothing to share', () => {
    expect(
      allocate(500, [
        ['a', 0],
        ['b', 1],
      ]),
    ).toEqual({ b: 500 });
    expect(allocate(500, [['a', 0]])).toEqual({});
  });

  it('keeps negative totals exact', () => {
    const parts = allocate(-101, [
      ['a', 1],
      ['b', 1],
    ]);
    expect(total(parts)).toBe(-101);
  });
});

describe('shares', () => {
  const members = ['a', 'b', 'c'];

  it('splits equally among everyone by default', () => {
    expect(shares(expense(), members)).toEqual({ a: 3334, b: 3333, c: 3333 });
  });

  it('splits equally among the people marked', () => {
    expect(shares(expense({ values: { a: 1, c: 1, b: 0 } }), members)).toEqual({
      a: 5000,
      c: 5000,
    });
  });

  it('uses exact amounts', () => {
    expect(
      shares(expense({ method: 'exact', values: { a: 2500, b: 7500, c: 0 } }), members),
    ).toEqual({ a: 2500, b: 7500 });
  });

  it('uses percentages (60/40)', () => {
    expect(shares(expense({ method: 'percent', values: { a: 60, b: 40 } }), members)).toEqual({
      a: 6000,
      b: 4000,
    });
  });

  it('uses shares (2 : 1 : 1)', () => {
    expect(shares(expense({ method: 'shares', values: { a: 2, b: 1, c: 1 } }), members)).toEqual({
      a: 5000,
      b: 2500,
      c: 2500,
    });
  });

  it('adds adjustments on top of an equal part', () => {
    // 100.00 with +10.00 for b: the other 90.00 equally → a 30, b 40, c 30.
    expect(shares(expense({ method: 'adjust', values: { a: 0, b: 1000, c: 0 } }), members)).toEqual(
      { a: 3000, b: 4000, c: 3000 },
    );
  });

  it('shares items and spreads tax and tip in proportion', () => {
    const e = expense({
      method: 'items',
      amount: 12_000,
      items: [
        { name: 'Pasta', amount: 6000, people: ['a'] },
        { name: 'Steak', amount: 3000, people: ['b'] },
        { name: 'Wine', amount: 1000, people: ['a', 'b'] },
      ],
    });
    // Lines: a 6500, b 3500 (of 10000); the 2000 of tip goes 65 % / 35 %.
    expect(shares(e, members)).toEqual({ a: 7800, b: 4200 });
  });
});

describe('currency conversion', () => {
  it('converts parts and keeps them adding up to the converted total', () => {
    const e = { amount: 1001, rate: 117.25 };
    const parts = converted(e, { a: 501, b: 500 });
    expect(total(parts)).toBe(groupAmount(e));
    expect(groupAmount(e)).toBe(117_367);
  });

  it('keeps a negative part negative (an adjustment below zero)', () => {
    const e = { amount: 1000, rate: 117.5 };
    const parts = converted(e, { a: 1500, b: -500 });
    expect(parts).toEqual({ a: 176_250, b: -58_750 });
    expect(total(parts)).toBe(groupAmount(e));
  });

  it('leaves same-currency parts alone', () => {
    expect(converted({ amount: 10, rate: 1 }, { a: 10 })).toEqual({ a: 10 });
  });
});

describe('problem', () => {
  it('accepts a valid expense', () => {
    expect(problem(expense(), ['a', 'b'])).toBeNull();
  });

  it('refuses negative percentages and shares', () => {
    expect(problem(expense({ method: 'percent', values: { a: 120, b: -20 } }), ['a', 'b'])).toBe(
      'A percentage cannot be negative.',
    );
    expect(problem(expense({ method: 'shares', values: { a: 2, b: -1 } }), ['a', 'b'])).toBe(
      'A share cannot be negative.',
    );
  });

  it('needs a title, an amount and a payer that adds up', () => {
    expect(problem(expense({ title: ' ' } as never), ['a'])).toBe('Say what it was for.');
    expect(problem(expense({ amount: 0 }), ['a'])).toBe('Enter an amount.');
    expect(problem(expense({ paidBy: {} }), ['a'])).toBe('Pick who paid.');
    expect(problem(expense({ paidBy: { a: 4000, b: 5000 } }), ['a', 'b'])).toBe(
      'Who paid adds up to 90, not 100.',
    );
  });

  it('checks each method', () => {
    expect(problem(expense({ method: 'exact', values: { a: 100 } }), ['a'])).toBe(
      'The amounts add up to 1, not 100.',
    );
    expect(problem(expense({ method: 'percent', values: { a: 50, b: 40 } }), ['a'])).toBe(
      'The percentages add up to 90, not 100.',
    );
    expect(problem(expense({ method: 'shares', values: { a: 0 } }), ['a'])).toBe(
      'Give someone a share.',
    );
    expect(problem(expense({ method: 'adjust', values: { a: 20_000 } }), ['a'])).toBe(
      'The adjustments are more than the total.',
    );
    expect(problem(expense({ method: 'items' }), ['a'])).toBe('Add the items.');
    expect(
      problem(expense({ method: 'items', items: [{ name: 'x', amount: 100, people: [] }] }), ['a']),
    ).toBe('Every item needs someone.');
  });
});

describe('problem, who and how much', () => {
  it('refuses a payer, a sharer or an item for someone outside the group', () => {
    const outside =
      'Someone on this expense is not in the group. Take them out, or add them to the group.';
    expect(problem(expense({ paidBy: { zed: 10_000 } }), ['a', 'b'])).toBe(outside);
    expect(problem(expense({ values: { a: 1, zed: 1 } }), ['a', 'b'])).toBe(outside);
    const items = [{ name: 'Wine', amount: 10_000, people: ['a', 'zed'] }];
    expect(problem(expense({ method: 'items', items }), ['a', 'b'])).toBe(outside);
    expect(problem(expense({ method: 'items', items }), ['a', 'zed'])).toBeNull();
  });

  it('refuses parts below zero', () => {
    expect(problem(expense({ method: 'adjust', values: { a: 0, b: -20_000 } }), ['a', 'b'])).toBe(
      'An adjustment takes off more than that person’s part.',
    );
    expect(
      problem(expense({ method: 'adjust', values: { a: 0, b: -1000 } }), ['a', 'b']),
    ).toBeNull();
    expect(problem(expense({ method: 'exact', values: { a: 12_000, b: -2000 } }), ['a', 'b'])).toBe(
      'Amounts can’t be negative.',
    );
    expect(problem(expense({ paidBy: { a: 12_000, b: -2000 } }), ['a', 'b'])).toBe(
      'Nobody can pay less than zero.',
    );
  });

  it('refuses a rate that makes the amount too large to add up', () => {
    expect(
      problem(expense({ amount: 99_999_999_999, paidBy: { a: 99_999_999_999 }, rate: 117 }), ['a']),
    ).toBe('That amount is too large.');
  });
});

describe('peopleOn', () => {
  it('names payers with the sharers or the item people, as the method says', () => {
    const items = [{ name: 'Wine', amount: 1, people: ['c'] }];
    expect(peopleOn(expense({ values: { b: 1 }, items }))).toEqual(['a', 'b']);
    expect(peopleOn(expense({ method: 'items', values: { b: 1 }, items }))).toEqual(['a', 'c']);
  });
});
