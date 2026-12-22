// Search across all apps: what an app offers to be found and how a query finds it. Pure; the apps
// read their rows in `data/search-rows.ts`, the registry lists them. Tested in app-search.test.ts.

import type { Href } from 'expo-router';

import { normalizeSearch } from './search-text';

export type SearchRow = {
  /** Unique within its app. */
  id: string;
  title: string;
  /** What it is, an amount: shown beside the title. */
  detail: string;
  /** `YYYY-MM-DD`; newer rows come first. Empty for things without a day. */
  date: string;
  /** One of the app's own routes, so its lock covers it. */
  href: Href;
  /** Everything a query looks in (`searchableText`). */
  text: string;
};

/** The words of a row, ready to compare: a query never matches across two parts. */
export const searchableText = (parts: readonly (string | null | undefined)[]): string =>
  parts
    .filter((part): part is string => Boolean(part))
    .map(normalizeSearch)
    .join('\n');

/** An app shows at most this many results; past it the user types more. */
export const RESULTS_PER_APP = 20;

export type SearchFound = { rows: SearchRow[]; more: number };

const newestFirst = (a: SearchRow, b: SearchRow) =>
  a.date === b.date ? 0 : a.date < b.date ? 1 : -1;

/** The rows that contain every word of the query: titles that start with it first, then newest. */
export function searchRows(
  rows: readonly SearchRow[],
  query: string,
  limit = RESULTS_PER_APP,
): SearchFound {
  const needle = normalizeSearch(query);
  if (needle === '') return { rows: [], more: 0 };
  const words = needle.split(/\s+/);
  const found = rows
    .filter((row) => words.every((word) => row.text.includes(word)))
    .map((row) => ({ row, starts: normalizeSearch(row.title).startsWith(needle) }))
    .sort((a, b) => Number(b.starts) - Number(a.starts) || newestFirst(a.row, b.row));
  return {
    rows: found.slice(0, limit).map(({ row }) => row),
    more: Math.max(0, found.length - limit),
  };
}
