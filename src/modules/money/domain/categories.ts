// Pure Money logic: the categories a space starts with. Tested in categories.test.ts.

import type { CategoryKind, Space } from '../data/schema';

/** `key` says which default a category is after the user renames it ("Food" → "Hrana"). */
export type DefaultCategory = { key: string; kind: CategoryKind; name: string; emoji: string };

/** What each space starts with; the user edits them afterwards. */
export const defaultCategories: Record<Space, readonly DefaultCategory[]> = {
  private: [
    { key: 'food', kind: 'expense', name: 'Food', emoji: '🛒' },
    { key: 'eating_out', kind: 'expense', name: 'Eating out', emoji: '🍽️' },
    { key: 'transport', kind: 'expense', name: 'Transport', emoji: '🚌' },
    { key: 'home', kind: 'expense', name: 'Home', emoji: '🏠' },
    { key: 'health', kind: 'expense', name: 'Health', emoji: '💊' },
    { key: 'fun', kind: 'expense', name: 'Fun', emoji: '🎬' },
    { key: 'other', kind: 'expense', name: 'Other', emoji: '📦' },
    { key: 'salary', kind: 'income', name: 'Salary', emoji: '💼' },
    { key: 'other_income', kind: 'income', name: 'Other income', emoji: '💰' },
  ],
  business: [
    { key: 'fuel', kind: 'expense', name: 'Fuel', emoji: '⛽' },
    { key: 'supplies', kind: 'expense', name: 'Supplies', emoji: '🧰' },
    { key: 'services', kind: 'expense', name: 'Services', emoji: '🧾' },
    { key: 'taxes', kind: 'expense', name: 'Taxes', emoji: '🏛️' },
    { key: 'other', kind: 'expense', name: 'Other', emoji: '📦' },
    { key: 'revenue', kind: 'income', name: 'Revenue', emoji: '💵' },
    { key: 'other_income', kind: 'income', name: 'Other income', emoji: '💰' },
  ],
};

/** The defaults in the order they are written to an empty table; the index is their position. */
export const seedList: readonly (DefaultCategory & { space: Space })[] = [
  ...defaultCategories.private.map((category) => ({ space: 'private' as const, ...category })),
  ...defaultCategories.business.map((category) => ({ space: 'business' as const, ...category })),
];

type KeyedCategory = {
  id: string;
  space: Space;
  kind: CategoryKind;
  name: string;
  key: string | null;
  position: number;
  archivedAt: string | null;
};

/**
 * Keys for categories written before keys existed. Positions could not be changed back then, so the
 * default at the same position is the one the row started as, whatever it is called now; a category
 * the user added sits after all of them. Nothing to do once any row has a key.
 */
export function missingKeys(categories: readonly KeyedCategory[]): { id: string; key: string }[] {
  if (categories.some((category) => category.key !== null)) return [];
  return categories.flatMap((category) => {
    const seed = seedList[category.position];
    return seed && seed.space === category.space && seed.kind === category.kind
      ? [{ id: category.id, key: seed.key }]
      : [];
  });
}

/**
 * The live expense category meant by a default's English name: by key, then by name (categories
 * the user made), then "Other", then the first one. Null when the space has none.
 */
export function findDefault<T extends KeyedCategory>(
  categories: readonly T[],
  space: Space,
  name: string,
): T | null {
  const live = categories.filter(
    (c) => c.space === space && c.kind === 'expense' && c.archivedAt === null,
  );
  const wanted = (label: string) => {
    const key = defaultCategories[space].find((c) => c.kind === 'expense' && c.name === label)?.key;
    return (
      (key ? live.find((c) => c.key === key) : undefined) ??
      live.find((c) => c.name.toLowerCase() === label.toLowerCase())
    );
  };
  return wanted(name) ?? wanted('Other') ?? live[0] ?? null;
}

/** A trimmed name, or null when it is empty. */
export const normalizeName = (name: string): string | null =>
  name.trim().replace(/\s+/g, ' ') || null;

/** Whether a space already has a live category of that kind with the same name (case-insensitive). */
export const nameTaken = (
  categories: readonly { kind: CategoryKind; name: string; archivedAt: string | null }[],
  kind: CategoryKind,
  name: string,
): boolean =>
  categories.some(
    (c) => !c.archivedAt && c.kind === kind && c.name.toLowerCase() === name.toLowerCase(),
  );

/** The ids in their new order after moving one a place up or down among `ids`; unchanged at an end. */
export function movedOrder(ids: readonly string[], id: string, by: -1 | 1): string[] {
  const from = ids.indexOf(id);
  const to = from + by;
  const next = [...ids];
  if (from < 0 || to < 0 || to >= ids.length) return next;
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}

const between = (low: number, high: number) => (code: number) => code >= low && code <= high;
const isRegional = between(0x1f1e6, 0x1f1ff);
/** Parts that change the symbol before them: variation selector, keycap, skin tone, flag tags. */
const isModifier = (code: number) =>
  code === 0xfe0f ||
  code === 0x20e3 ||
  between(0x1f3fb, 0x1f3ff)(code) ||
  between(0xe0020, 0xe007f)(code);
const isPicture = (code: number) =>
  between(0x203c, 0x3299)(code) || between(0x1f000, 0x1faff)(code);
const JOINER = 0x200d;

/**
 * The emoji in a field's text: one symbol of any length (a family or a flag is many code units), or
 * null when it is empty, more than one, or not a picture. Walks code points instead of using
 * `\p{Emoji}`, which not every JavaScript engine on a phone knows.
 */
export function singleEmoji(text: string): string | null {
  const trimmed = text.trim();
  const codes = [...trimmed].map((char) => char.codePointAt(0) ?? 0);
  const [first = 0, second = 0] = codes;
  if (isRegional(first)) return codes.length === 2 && isRegional(second) ? trimmed : null;
  if (/^[#*0-9]\uFE0F?\u20E3$/.test(trimmed)) return trimmed;
  if (!isPicture(first)) return null;
  for (let at = 1; at < codes.length; at += 1) {
    const code = codes[at] ?? 0;
    if (isModifier(code)) continue;
    if (code !== JOINER || !isPicture(codes[at + 1] ?? 0)) return null;
    at += 1;
  }
  return trimmed;
}
