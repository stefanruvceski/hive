// Pure Money logic: searching, filtering and CSV export of entries. Tested in search.test.ts.

import { allocate, minorToText, normalizeDecimal } from '@/utils/amount';
import { normalizeSearch } from '@/utils/search-text';

import { type EntryLike, groupItems } from './entries';
import type { EntryKind } from '../data/schema';

export type SearchEntry = EntryLike & {
  businessId: string | null;
  kind: EntryKind;
  amountMinor: number;
  currency: string;
  rate: number;
  note: string;
  /** What was bought, on a receipt's line. */
  itemName?: string | null;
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

export type SearchIndex<T extends SearchEntry> = {
  entry: T;
  /** Everything the query looks in, normalized once. */
  text: string;
  /** The amount (own currency and RSD) as "1234.50". */
  amounts: string[];
  categoryIds: string[];
}[];

/**
 * What a query is matched against, built once per change of the data so typing only compares
 * strings: the note, category, item and owner names, the kind and the amounts.
 */
export function buildSearchIndex<T extends SearchEntry>(
  entries: readonly T[],
  items: readonly SearchItem[],
  categoryNames: ReadonlyMap<string, string>,
  businessNames: ReadonlyMap<string, string> = new Map(),
): SearchIndex<T> {
  const itemsOf = groupItems(items);
  return entries.map((entry) => {
    const parts = itemsOf.get(entry.id) ?? [];
    const categoryIds = [
      ...(entry.categoryId ? [entry.categoryId] : []),
      ...parts.map((part) => part.categoryId),
    ];
    // An owner only tells entries apart once there is more than one.
    const owner =
      businessNames.size === 0
        ? ''
        : entry.space === 'private'
          ? 'Private'
          : (businessNames.get(entry.businessId ?? '') ?? '');
    const words = [
      entry.note,
      entry.itemName ?? '',
      ...categoryIds.map((id) => categoryNames.get(id) ?? ''),
      ...parts.map((part) => part.name),
      owner,
      entry.kind,
    ];
    return {
      entry,
      // A line break between the parts, so a query never matches across two of them.
      text: words.map(normalizeSearch).join('\n'),
      amounts: [entry.amountMinor, entry.amountRsdMinor].map((minor) =>
        minorToText(Math.abs(minor)),
      ),
      categoryIds,
    };
  });
}

/** A query that is an amount ("1.234,50", "1234") as plain decimals to look for; else none. */
function amountNeedles(query: string): string[] {
  const plain = normalizeDecimal(query);
  if (!/^\d+(\.\d*)?$/.test(plain)) return [];
  // "1.234" may be a grouped thousand or the start of a decimal: look for both.
  return /^\d{1,3}\.\d{3}$/.test(plain) ? [plain, plain.replace('.', '')] : [plain];
}

/** The entries of an index that match every part of the filter. */
export function searchIndex<T extends SearchEntry>(index: SearchIndex<T>, filter: Filter): T[] {
  const needle = normalizeSearch(filter.query);
  const amounts = amountNeedles(filter.query);
  const { kind, from, to, categoryId } = filter;
  return index
    .filter(({ entry, text, amounts: own, categoryIds }) => {
      if (kind && entry.kind !== kind) return false;
      if (from && entry.date < from) return false;
      if (to && entry.date > to) return false;
      if (categoryId && !categoryIds.includes(categoryId)) return false;
      if (!needle) return true;
      return (
        text.includes(needle) ||
        amounts.some((wanted) => own.some((amount) => amount.startsWith(wanted)))
      );
    })
    .map(({ entry }) => entry);
}

/** Entries that match every part of the filter. The query looks in the note, category and item names. */
export function filterEntries<T extends SearchEntry>(
  entries: readonly T[],
  items: readonly SearchItem[],
  categoryNames: ReadonlyMap<string, string>,
  filter: Filter,
): T[] {
  return searchIndex(buildSearchIndex(entries, items, categoryNames), filter);
}

/**
 * A text cell a spreadsheet would run as a formula ("=", "+", "-", "@", tab, CR first) gets a
 * leading apostrophe; plain numbers such as "-12.50" stay numbers.
 */
const defuse = (cell: string) =>
  /^[=+\-@\t\r]/.test(cell) && !/^-?\d+([.,]\d+)?$/.test(cell) ? `'${cell}` : cell;
const quote = (raw: string, delimiter: string) => {
  const cell = defuse(raw);
  // A decimal comma needs no quotes when the columns are split by semicolons.
  if (delimiter === ';' && /^-?\d+,\d+$/.test(cell)) return cell;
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
 * `standard` is comma-separated with decimal points; `serbian` is what Excel with Serbian (or most
 * European) settings opens as columns: semicolons and decimal commas.
 */
export type CsvStyle = 'standard' | 'serbian';

/**
 * One row per entry, or per item for a split entry (the RSD value is shared out in proportion).
 * UTF-8 with a byte-order mark so spreadsheets open it correctly.
 */
export function toCsv(
  entries: readonly SearchEntry[],
  items: readonly SearchItem[],
  categoryNames: ReadonlyMap<string, string>,
  businessNames: ReadonlyMap<string, string> = new Map(),
  style: CsvStyle = 'standard',
): string {
  const itemsOf = groupItems(items);
  const delimiter = style === 'serbian' ? ';' : ',';
  const decimal = (plain: string) => (style === 'serbian' ? plain.replace('.', ',') : plain);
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
      decimal(minorToText(amountMinor)),
      entry.currency,
      decimal(String(entry.rate)),
      decimal(minorToText(rsdMinor)),
      entry.note,
    ];
    const parts = itemsOf.get(entry.id) ?? [];
    if (parts.length === 0) {
      const category = entry.categoryId ? (categoryNames.get(entry.categoryId) ?? '') : '';
      rows.push(base(category, entry.itemName ?? '', entry.amountMinor, entry.amountRsdMinor));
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
  return `﻿${rows.map((row) => row.map((cell) => quote(cell, delimiter)).join(delimiter)).join('\r\n')}\r\n`;
}
