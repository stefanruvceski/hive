import { buildSearchIndex, emptyFilter, searchIndex, type SearchEntry, toCsv } from './search';

const entry = (id: string, extra: Partial<SearchEntry> = {}): SearchEntry => ({
  id,
  kind: 'expense',
  space: 'private',
  businessId: null,
  amountMinor: 123450,
  currency: 'RSD',
  rate: 1,
  amountRsdMinor: 123450,
  categoryId: 'food',
  date: '2026-11-02',
  createdAt: '',
  note: '',
  ...extra,
});
const names = new Map([['food', 'Food']]);

describe('searchIndex', () => {
  const index = buildSearchIndex(
    [
      entry('a', { itemName: 'Mleko 1l', note: 'Maxi' }),
      entry('b', { space: 'business', businessId: 'b1', amountMinor: 9900, amountRsdMinor: 9900 }),
    ],
    [],
    names,
    new Map([['b1', 'Shop']]),
  );
  const ids = (query: string) =>
    searchIndex(index, { ...emptyFilter, query }).map((found) => found.id);

  it('finds a receipt line by what was bought, and entries by their owner', () => {
    expect(ids('mleko')).toEqual(['a']);
    expect(ids('shop')).toEqual(['b']);
  });

  it('finds an amount however it is written', () => {
    expect(ids('1234')).toEqual(['a']);
    expect(ids('1.234,50')).toEqual(['a']);
    expect(ids('1,234.50')).toEqual(['a']);
    expect(ids('99')).toEqual(['b']);
    expect(ids('77')).toEqual([]);
  });

  it('never matches across two fields', () => {
    expect(ids('maxi food')).toEqual([]);
  });
});

it('writes a CSV that Serbian Excel opens as columns (F24)', () => {
  const csv = toCsv(
    [entry('a', { currency: 'EUR', amountMinor: -1250, rate: 117.2, note: 'a; b' })],
    [],
    names,
    new Map(),
    'serbian',
  );
  const [, line] = csv.split('\r\n');
  expect(line).toBe('2026-11-02;Private;expense;Food;;-12,50;EUR;117,2;1234,50;"a; b"');
});
