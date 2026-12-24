// "coffee 350" or "+50000 salary" typed into Search, read as an entry. Pure. Tested in
// typed-entry.test.ts.
import { parseAmount } from '@/utils/amount';
import { normalizeSearch } from '@/utils/search-text';

export type TypedEntry = { kind: 'expense' | 'income'; amountMinor: number; note: string };

/** Dinars may be named; another currency needs a rate, so it is left to the entry form. */
const DINAR = /^(rsd|din|dinar|dinara)\.?$/;
/** A number with one of these is a weight, a distance or a time, not money. */
const NOT_MONEY = /^(kg|g|km|m|l|ml|h|min|s|x|%|€|\$|eur|euro|evra|usd|chf|gbp)$/;

/** Dinars with a thousands dot ("1.200") are 1200 here: the action shows the sum before it saves. */
function amountIn(word: string): number | null {
  const plain = /^\d{1,3}([.,])\d{3}$/.test(word) ? word.replace(/[.,]/, '') : word;
  return parseAmount(plain);
}

/** An amount at the start or the end, and words that say what for; null for anything else. */
export function readTypedEntry(text: string): TypedEntry | null {
  const words = text.trim().split(/\s+/);
  const last = words.at(-1);
  if (last !== undefined && DINAR.test(last.toLowerCase())) words.pop();
  else if (DINAR.test(words[1]?.toLowerCase() ?? '')) words.splice(1, 1);
  if (words.length < 2) return null;
  for (const at of [words.length - 1, 0]) {
    const word = words[at] ?? '';
    const income = word.startsWith('+');
    const amountMinor = amountIn(income ? word.slice(1) : word);
    if (amountMinor === null) continue;
    const rest = words.filter((_, index) => index !== at);
    if (rest.some((other) => NOT_MONEY.test(other.toLowerCase()))) return null;
    const note = rest.join(' ');
    if (!/\p{L}/u.test(note)) return null;
    return { kind: income ? 'income' : 'expense', amountMinor, note };
  }
  return null;
}

type PastEntry = {
  kind: string;
  note: string;
  itemName: string | null;
  categoryId: string | null;
  createdAt: string;
};
type KnownCategory = {
  id: string;
  kind: string;
  space: string;
  name: string;
  key: string | null;
  archivedAt: string | null;
};

/**
 * The private category for what was typed: where the same words went last time (by hand or on a
 * receipt), then a category of that name, then "Other". Null when the list has nothing to offer.
 */
export function categoryForTyped<C extends KnownCategory>(
  { kind, note }: Pick<TypedEntry, 'kind' | 'note'>,
  past: readonly PastEntry[],
  categories: readonly C[],
): C | null {
  const live = categories.filter(
    (category) =>
      category.space === 'private' && category.kind === kind && category.archivedAt === null,
  );
  const byId = new Map(live.map((category) => [category.id, category]));
  const wanted = normalizeSearch(note);
  const startsSo = (name: string | null) =>
    name !== null && ` ${normalizeSearch(name)}`.includes(` ${wanted}`);
  let same: PastEntry | null = null;
  let like: PastEntry | null = null;
  for (const entry of past) {
    if (entry.kind !== kind || !entry.categoryId || !byId.has(entry.categoryId)) continue;
    if (normalizeSearch(entry.note) === wanted) {
      if (!same || entry.createdAt > same.createdAt) same = entry;
    } else if (startsSo(entry.note) || startsSo(entry.itemName)) {
      if (!like || entry.createdAt > like.createdAt) like = entry;
    }
  }
  const known = byId.get((same ?? like)?.categoryId ?? '');
  return (
    known ??
    live.find((category) => normalizeSearch(category.name) === wanted) ??
    live.find((category) => category.key === 'other') ??
    live.at(-1) ??
    null
  );
}
