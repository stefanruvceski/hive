// Pure Money logic: searching, filtering and CSV export of entries. Tested in search.test.ts.

import { allocate, minorToText } from '@/utils/amount';
import { normalizeSearch } from '@/utils/search-text';

import type { EntryLike } from './entries';
import type { EntryKind } from '../data/schema';

export type SearchEntry = EntryLike & {
  businessId: string | null;
  kind: EntryKind;
  amountMinor: number;
  currency: string;
  rate: number;
  note: string;
};
export type SearchItem = { entryId: string; name: string; amountMinor: number; categoryId: string };

export type Filter = {
  query: string;
  categoryId: string | null;
  kind: EntryKind | null;
  /** Inclusive `YYYY-MM-DD` bounds. */
  from: string | null;
  to: string | null;
};

export const emptyFilter: Filter = {
  query: '',
  categoryId: null,
  kind: null,
  from: null,
  to: null,
};

export const isFiltering = (filter: Filter): boolean =>
  filter.query.trim() !== '' ||
  filter.categoryId !== null ||
  filter.kind !== null ||
  filter.from !== null ||
  filter.to !== null;

/** Entries that match every part of the filter. The query looks in the note, category and item names. */
export function filterEntries<T extends SearchEntry>(
  entries: readonly T[],
  items: readonly SearchItem[],
  categoryNames: ReadonlyMap<string, string>,
  filter: Filter,
): T[] {
  const needle = normalizeSearch(filter.query);
  const itemsOf = new Map<string, SearchItem[]>();
  for (const item of items) itemsOf.set(item.entryId, [...(itemsOf.get(item.entryId) ?? []), item]);
  return entries.filter((entry) => {
    const parts = itemsOf.get(entry.id) ?? [];
    if (filter.kind && entry.kind !== filter.kind) return false;
    if (filter.from && entry.date < filter.from) return false;
    if (filter.to && entry.date > filter.to) return false;
    if (
      filter.categoryId &&
      entry.categoryId !== filter.categoryId &&
      !parts.some((part) => part.categoryId === filter.categoryId)
    ) {
      return false;
    }
    if (!needle) return true;
    const haystack = [
      entry.note,
      entry.categoryId ? (categoryNames.get(entry.categoryId) ?? '') : '',
      ...parts.flatMap((part) => [part.name, categoryNames.get(part.categoryId) ?? '']),
    ];
    return haystack.some((text) => normalizeSearch(text).includes(needle));
  });
}

/**
 * A text cell a spreadsheet would run as a formula ("=", "+", "-", "@", tab, CR first) gets a
 * leading apostrophe; plain numbers such as "-12.50" stay numbers.
 */
const defuse = (cell: string) =>
  /^[=+\-@\t\r]/.test(cell) && !/^-?\d+(\.\d+)?$/.test(cell) ? `'${cell}` : cell;
const quote = (raw: string) => {
  const cell = defuse(raw);
  return /[",\r\n;]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
};

export const csvHeader = [
  'date',
  'owner',
  'kind',
  'category',
  'item',
  'amount',
  'currency',
  'rate',
  'amount_rsd',
  'note',
] as const;

/**
 * One row per entry, or per item for a split entry (the RSD value is shared out in proportion).
 * UTF-8 with a byte-order mark so spreadsheets open it correctly.
 */
export function toCsv(
  entries: readonly SearchEntry[],
  items: readonly SearchItem[],
  categoryNames: ReadonlyMap<string, string>,
  businessNames: ReadonlyMap<string, string> = new Map(),
): string {
  const itemsOf = new Map<string, SearchItem[]>();
  for (const item of items) itemsOf.set(item.entryId, [...(itemsOf.get(item.entryId) ?? []), item]);
  const rows: string[][] = [[...csvHeader]];
  for (const entry of entries) {
    const base = (category: string, item: string, amountMinor: number, rsdMinor: number) => [
      entry.date,
      entry.space === 'private'
        ? 'Private'
        : (businessNames.get(entry.businessId ?? '') ?? 'Business'),
      entry.kind,
      category,
      item,
      minorToText(amountMinor),
      entry.currency,
      String(entry.rate),
      minorToText(rsdMinor),
      entry.note,
    ];
    const parts = itemsOf.get(entry.id) ?? [];
    if (parts.length === 0) {
      const category = entry.categoryId ? (categoryNames.get(entry.categoryId) ?? '') : '';
      rows.push(base(category, '', entry.amountMinor, entry.amountRsdMinor));
      continue;
    }
    // The RSD parts add up to the entry's RSD amount exactly (largest remainder).
    const rsdParts = allocate(
      entry.amountRsdMinor,
      parts.map((part) => part.amountMinor),
    );
    parts.forEach((part, index) => {
      const rsd = rsdParts[index] ?? 0;
      rows.push(base(categoryNames.get(part.categoryId) ?? '', part.name, part.amountMinor, rsd));
    });
  }
  return `﻿${rows.map((row) => row.map(quote).join(',')).join('\r\n')}\r\n`;
}
