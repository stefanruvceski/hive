import { itemProblem, parsePrice, parseQuantity } from './item-edit';

describe('parseQuantity', () => {
  it.each([
    ['0.535', 0.535],
    ['0,535', 0.535],
    ['38,5', 38.5],
    ['1.200,5', 1200.5],
    ['3', 3],
  ])('reads %s as %d', (text, value) => {
    expect(parseQuantity(text)).toBe(value);
  });

  it.each(['0', '0,0', '-1', '', '1,2,3', 'kg'])('refuses "%s"', (text) => {
    expect(parseQuantity(text)).toBeNull();
  });
});

describe('parsePrice', () => {
  it('reads para and allows a free line', () => {
    expect(parsePrice('199,90')).toBe(19990);
    expect(parsePrice('199.9')).toBe(19990);
    expect(parsePrice('0')).toBe(0);
    expect(parsePrice('-5')).toBeNull();
  });
});

describe('itemProblem', () => {
  it('says what is wrong, the quantity first', () => {
    expect(itemProblem('0', '10')).toMatch(/quantity/);
    expect(itemProblem('1', '1.234')).toMatch(/Did you mean 1234/);
    expect(itemProblem('0,535', '1.299,99')).toBeNull();
  });
});
