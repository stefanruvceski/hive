import {
  categoryFor,
  inputsToValues,
  itemsTotal,
  lastRate,
  lastUsedGroup,
  leftToAssign,
  parseDefault,
  parseNumber,
  parseSigned,
  payersFrom,
  percentLeft,
  valuesToInputs,
} from './expense-form';

describe('expense form', () => {
  it('parses signed amounts', () => {
    expect(parseSigned('12,5')).toBe(1250);
    expect(parseSigned('-3')).toBe(-300);
    expect(parseSigned('−3.20')).toBe(-320);
    expect(parseSigned('')).toBe(0);
    expect(parseSigned('abc')).toBeNull();
  });

  it('parses numbers', () => {
    expect(parseNumber('60')).toBe(60);
    expect(parseNumber('12,5')).toBe(12.5);
    expect(parseNumber('-1')).toBeNull();
  });

  it('turns the form into stored values per method', () => {
    const members = ['a', 'b'];
    expect(inputsToValues('equal', members, new Set(['b']), {})).toEqual({ values: { b: 1 } });
    expect(inputsToValues('percent', members, new Set(), { a: '60', b: '40' })).toEqual({
      values: { a: 60, b: 40 },
    });
    expect(inputsToValues('exact', members, new Set(), { a: '12.50', b: '' })).toEqual({
      values: { a: 1250 },
    });
    expect(inputsToValues('adjust', members, new Set(), { a: '5', b: '' })).toEqual({
      values: { a: 500, b: 0 },
    });
    expect(inputsToValues('shares', members, new Set(), { a: 'x' })).toEqual({
      error: 'Check the numbers for each person.',
    });
  });

  it('turns stored values back into field text', () => {
    expect(valuesToInputs('exact', { a: 1250, b: 300 })).toEqual({ a: '12,50', b: '3' });
    expect(valuesToInputs('percent', { a: 60 })).toEqual({ a: '60' });
  });

  it('reads a group default split for current members only', () => {
    expect(parseDefault('{"a":60,"b":40,"gone":1}', ['a', 'b'])).toEqual({ a: 60, b: 40 });
    expect(parseDefault('nope', ['a'])).toBeNull();
    expect(parseDefault(null, ['a'])).toBeNull();
  });

  it('reads who paid', () => {
    expect(payersFrom(1000, 'a', null)).toEqual({ a: 1000 });
    expect(payersFrom(1000, null, { a: '6', b: '4', c: '' })).toEqual({ a: 600, b: 400 });
    expect(payersFrom(1000, null, { a: '-1' })).toBeNull();
  });
});

describe('expense form, checks and suggestions', () => {
  it('needs someone ticked for an equal split', () => {
    expect(inputsToValues('equal', ['a', 'b'], new Set(), {})).toEqual({
      error: 'Pick who shares it.',
    });
    // Ticked in another group only: nobody here.
    expect(inputsToValues('equal', ['a', 'b'], new Set(['zed']), {})).toEqual({
      error: 'Pick who shares it.',
    });
  });

  it('says what is left to assign', () => {
    expect(leftToAssign(10_000, ['60', '15,5', ''])).toBe(2450);
    expect(leftToAssign(10_000, ['60', '50'])).toBe(-1000);
    expect(percentLeft(['33,3', '33,3', '33,3'])).toBe(0.1);
    expect(itemsTotal([{ amount: '12,50' }, { amount: 'x' }, { amount: '3' }])).toBe(1550);
  });

  const past = (id: string, groupId: string, title: string, category: string) => ({
    groupId,
    title,
    category,
    createdAt: `2026-12-0${id}T10:00:00.000Z`,
    currency: 'EUR',
    rate: Number(id) + 100,
  });
  const expenses = [
    past('1', 'g1', 'Lidl', 'Food'),
    past('3', 'g2', 'lidl ', 'Groceries'),
    past('2', 'g1', 'Taxi', 'Transport'),
  ];

  it('starts from the group used last, among those on offer', () => {
    expect(lastUsedGroup(expenses, ['g1', 'g2'])).toBe('g2');
    expect(lastUsedGroup(expenses, ['g1'])).toBe('g1');
    expect(lastUsedGroup(expenses, ['g9'])).toBeNull();
  });

  it('takes the category of the last expense with the same name', () => {
    expect(categoryFor(expenses, 'LIDL')).toBe('Groceries');
    expect(categoryFor(expenses, 'Cinema')).toBeNull();
    expect(categoryFor(expenses, ' ')).toBeNull();
  });

  it('remembers the last rate into the same group currency', () => {
    const groups = [
      { id: 'g1', currency: 'RSD' },
      { id: 'g2', currency: 'CHF' },
    ];
    expect(lastRate(expenses, groups, 'EUR', 'RSD')).toBe(102);
    expect(lastRate(expenses, groups, 'USD', 'RSD')).toBeNull();
  });
});
