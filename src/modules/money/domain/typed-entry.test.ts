import { categoryForTyped, readTypedEntry } from './typed-entry';

describe('readTypedEntry', () => {
  it.each([
    ['coffee 350', 'expense', 35_000, 'coffee'],
    ['350 coffee', 'expense', 35_000, 'coffee'],
    ['  ručak sa Anom 1.200 rsd ', 'expense', 120_000, 'ručak sa Anom'],
    ['350 din kafa', 'expense', 35_000, 'kafa'],
    ['hleb 89,99', 'expense', 8_999, 'hleb'],
    ['plata +50000', 'income', 5_000_000, 'plata'],
    ['+50000 plata', 'income', 5_000_000, 'plata'],
  ])('reads %s', (text, kind, amountMinor, note) => {
    expect(readTypedEntry(text)).toEqual({ kind, amountMinor, note });
  });

  it.each(['', '350', 'coffee', '82.4 kg', '5 km run', 'hotel 80 eur', '2 3', 'coffee 0', '€ 20'])(
    'leaves "%s" alone',
    (text) => expect(readTypedEntry(text)).toBeNull(),
  );
});

describe('categoryForTyped', () => {
  const category = (id: string, name: string, more = {}) => ({
    id,
    name,
    kind: 'expense',
    space: 'private',
    key: null,
    archivedAt: null,
    ...more,
  });
  const categories = [
    category('food', 'Food'),
    category('fun', 'Fun'),
    category('old', 'Old', { archivedAt: '2026-01-01' }),
    category('work', 'Kafa', { space: 'business' }),
    category('other', 'Other', { key: 'other' }),
  ];
  const past = (note: string, categoryId: string, createdAt: string, itemName = null as string | null) => ({ kind: 'expense', note, itemName, categoryId, createdAt }); // prettier-ignore
  const pick = (note: string, entries: ReturnType<typeof past>[] = []) =>
    categoryForTyped({ kind: 'expense', note }, entries, categories)?.id;

  it('follows the same words last time, before something only like it', () => {
    const entries = [
      past('Kafa', 'food', '2026-12-01'),
      past('kafa', 'fun', '2026-12-05'),
      past('Kafa za kuću', 'food', '2026-12-09'),
    ];
    expect(pick('kafa', entries)).toBe('fun');
  });

  it('learns from the lines of receipts', () => {
    expect(pick('mleko', [past('Lidl', 'food', '2026-12-01', 'SVEŽE MLEKO 1L')])).toBe('food');
  });

  it('never picks an archived or a business category', () => {
    expect(pick('kafa', [past('kafa', 'old', '2026-12-01')])).toBe('other');
  });

  it('takes a category called so, else Other', () => {
    expect(pick('food')).toBe('food');
    expect(pick('parking')).toBe('other');
    expect(categoryForTyped({ kind: 'income', note: 'x' }, [], categories)).toBeNull();
  });
});
