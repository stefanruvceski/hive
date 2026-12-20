import {
  inputsToValues,
  parseDefault,
  parseNumber,
  parseSigned,
  payersFrom,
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
    expect(valuesToInputs('exact', { a: 1250, b: 300 })).toEqual({ a: '12.50', b: '3' });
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
