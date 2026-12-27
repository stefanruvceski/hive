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
  /** Everything a query looks in (`searchableText`), the title's own words first. */
  text: string;
};

/** The words of a row, ready to compare: a query never matches across two parts. */
export const searchableText = (parts: readonly (string | null | undefined)[]): string =>
  // Joined first: one pass over the text instead of one for every part of thousands of rows.
  normalizeSearch(parts.filter(Boolean).join('\n'));

/** An app shows at most this many results; past it the user types more. */
export const RESULTS_PER_APP = 20;

export type SearchFound = { rows: SearchRow[]; more: number };

const newestFirst = (a: SearchRow, b: SearchRow) =>
  a.date === b.date ? 0 : a.date < b.date ? 1 : -1;

/**
 * Puts `row` in its place among the best `limit`, after the ones as good as it. A short word finds
 * thousands of rows and only the first few are shown, so the rest is never sorted.
 */
function keepBest(best: SearchRow[], row: SearchRow, limit: number) {
  const last = best[limit - 1];
  if (last && newestFirst(row, last) >= 0) return;
  let at = best.length;
  for (let before = best[at - 1]; before && newestFirst(row, before) < 0; before = best[at - 1]) {
    at -= 1;
  }
  best.splice(at, 0, row);
  if (best.length > limit) best.pop();
}

/** The rows that contain every word of the query: titles that start with it first, then newest. */
export function searchRows(
  rows: readonly SearchRow[],
  query: string,
  limit = RESULTS_PER_APP,
): SearchFound {
  const needle = normalizeSearch(query);
  if (needle === '') return { rows: [], more: 0 };
  const words = needle.split(/\s+/);
  const starting: SearchRow[] = [];
  const others: SearchRow[] = [];
  let count = 0;
  for (const row of rows) {
    if (!words.every((word) => row.text.includes(word))) continue;
    count += 1;
    keepBest(row.text.startsWith(needle) ? starting : others, row, limit);
  }
  return {
    rows: [...starting, ...others].slice(0, limit),
    more: Math.max(0, count - limit),
  };
}
