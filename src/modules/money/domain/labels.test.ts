import { entryAmount, entryTitle, type Labels, ownerName } from './labels';

const labels: Labels = {
  categories: new Map([['food', '🛒 Food']]),
  businesses: new Map([['b1', 'Shop']]),
  split: new Set(['s']),
};
const base = {
  id: 'a',
  kind: 'expense' as const,
  space: 'private' as const,
  businessId: null,
  categoryId: null as string | null,
};

describe('entryTitle', () => {
  it('names the category, and tells "none" from "several" (F25)', () => {
    expect(entryTitle({ ...base, categoryId: 'food' }, labels)).toBe('🛒 Food');
    expect(entryTitle(base, labels)).toBe('No category');
    expect(entryTitle({ ...base, id: 's' }, labels)).toBe('Several categories');
  });

  it('names the way of a payout', () => {
    const payout = { ...base, kind: 'payout' as const, businessId: 'b1' };
    expect(entryTitle(payout, labels)).toBe('Payout Shop → Private');
  });
});

describe('entryAmount', () => {
  const amount = { space: 'private' as const, currency: 'RSD', amountMinor: 12345 };

  it('signs money out and in, para included', () => {
    expect(entryAmount({ ...amount, kind: 'expense' })).toEqual({
      text: '−123,45 RSD',
      moneyIn: false,
    });
    expect(entryAmount({ ...amount, kind: 'income' })).toEqual({
      text: '+123,45 RSD',
      moneyIn: true,
    });
  });

  it('shows a refund as money in, and a payout by the side it is on', () => {
    expect(entryAmount({ ...amount, kind: 'expense', amountMinor: -500 }).text).toBe('+5 RSD');
    expect(entryAmount({ ...amount, kind: 'payout' }).moneyIn).toBe(true);
    expect(entryAmount({ ...amount, kind: 'payout', space: 'business' }).moneyIn).toBe(false);
  });
});

it('names the owner, also of a business that is gone', () => {
  expect(ownerName({ space: 'private', businessId: null }, labels)).toBe('Private');
  expect(ownerName({ space: 'business', businessId: 'b1' }, labels)).toBe('Shop');
  expect(ownerName({ space: 'business', businessId: 'b9' }, labels)).toBe('Business');
});
