import { findDefault, missingKeys, movedOrder, seedList, singleEmoji } from './categories';
import { byRecentUse } from './entries';

/** The defaults as an install from before keys has them. */
const old = seedList.map((seed, position) => ({
  id: `c${position}`,
  space: seed.space,
  kind: seed.kind,
  name: seed.name,
  key: null as string | null,
  position,
  archivedAt: null as string | null,
}));

describe('category keys (F4)', () => {
  it('gives an old install its keys by position, so a renamed Food is still Food', () => {
    const renamed = old.map((c) => (c.name === 'Food' ? { ...c, name: 'Hrana' } : c));
    const keys = new Map(missingKeys(renamed).map(({ id, key }) => [id, key]));
    const keyed = renamed.map((c) => ({ ...c, key: keys.get(c.id) ?? null }));
    expect(findDefault(keyed, 'private', 'Food')?.name).toBe('Hrana');
  });

  it('leaves categories the user added, and lists that have keys, alone', () => {
    const own = { ...old[0]!, id: 'own', name: 'Dog', position: seedList.length };
    expect(missingKeys([...old, own]).some(({ id }) => id === 'own')).toBe(false);
    expect(missingKeys(old.map((c, i) => (i === 0 ? { ...c, key: 'food' } : c)))).toEqual([]);
  });

  it('falls back to Other when the category is archived', () => {
    const archived = old.map((c) => (c.name === 'Food' ? { ...c, archivedAt: '2026-01-01' } : c));
    expect(findDefault(archived, 'private', 'Food')?.name).toBe('Other');
  });
});

it('moves one place at a time and stops at the ends', () => {
  expect(movedOrder(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
  expect(movedOrder(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
  expect(movedOrder(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
});

describe('singleEmoji (F23)', () => {
  it.each(['🛒', '🍽️', '🇷🇸', '👨‍👩‍👧‍👦', '👍🏽', '1️⃣', '🏴󠁧󠁢󠁥󠁮󠁧󠁿', '☕'])('takes %s', (emoji) => {
    expect(singleEmoji(` ${emoji} `)).toBe(emoji);
  });

  it.each(['', 'a', '🛒🛒', '🛒a', '🇷🇸🇷🇸', '12'])('refuses "%s"', (text) => {
    expect(singleEmoji(text)).toBeNull();
  });
});

it('puts the categories used last first and keeps the order of the rest (F1)', () => {
  const used = (categoryId: string, date: string) => ({
    id: `${categoryId}${date}`,
    kind: 'expense' as const,
    space: 'private' as const,
    amountRsdMinor: 1,
    categoryId,
    date,
    createdAt: date,
  });
  const order = byRecentUse(
    [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
    [used('c', '2026-11-01'), used('d', '2026-11-02'), used('c', '2026-10-01')],
  );
  expect(order.map((c) => c.id)).toEqual(['d', 'c', 'a', 'b']);
});
