import { searchableText, type SearchRow, searchRows } from './app-search';

const row = (id: string, title: string, date = '', extra = ''): SearchRow => ({
  id,
  title,
  detail: '',
  date,
  href: '/',
  text: searchableText([title, extra]),
});
const ids = (rows: readonly SearchRow[], query: string) =>
  searchRows(rows, query).rows.map(({ id }) => id);

describe('searchRows', () => {
  it('finds nothing until something is typed', () => {
    expect(searchRows([row('a', 'Milk')], '  ')).toEqual({ rows: [], more: 0 });
  });

  it('matches either script, with or without diacritics', () => {
    const rows = [row('a', 'Ћевапи'), row('b', 'Šećer')];
    expect(ids(rows, 'cevapi')).toEqual(['a']);
    expect(ids(rows, 'шећер')).toEqual(['b']);
  });

  it('wants every word, wherever it is', () => {
    const rows = [row('a', 'Lidl', '', 'mleko'), row('b', 'Maxi', '', 'mleko')];
    expect(ids(rows, 'mleko lidl')).toEqual(['a']);
  });

  it('puts titles that start with the query first, then the newest', () => {
    const rows = [
      row('old', 'Best gym', '2026-01-01'),
      row('new', 'My gym', '2026-12-01'),
      row('starts', 'Gym', '2025-01-01'),
    ];
    expect(ids(rows, 'gym')).toEqual(['starts', 'new', 'old']);
  });

  it('puts a habit first when its name starts with the query, whatever its emoji', () => {
    const habit = { ...row('h', '💧 Water'), text: searchableText(['Water']) };
    expect(ids([row('n', 'Buy water', '2026-12-01'), habit], 'wat')).toEqual(['h', 'n']);
  });

  it('keeps the newest of many, and the given order within a day', () => {
    const rows = [
      row('a', 'Big tea', '2026-01-01'),
      row('b', 'Big tea', '2026-03-01'),
      row('c', 'Big tea', '2026-03-01'),
      row('d', 'Big tea', '2026-04-01'),
      row('e', 'Tea', '2025-01-01'),
    ];
    const found = searchRows(rows, 'tea', 3);
    expect(found.rows.map(({ id }) => id)).toEqual(['e', 'd', 'b']);
    expect(found.more).toBe(2);
  });

  it('says how many it left out', () => {
    const rows = [row('a', 'Tea'), row('b', 'Tea'), row('c', 'Tea')];
    const found = searchRows(rows, 'tea', 2);
    expect(found.rows).toHaveLength(2);
    expect(found.more).toBe(1);
  });
});
