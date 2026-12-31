// What the shelf shows, and how a book stands with the reader. Pure; tested in shelf.test.ts.
import { normalizeSearch } from '@/utils/search-text';

import type { ItemKind, ReadingState, SendResult, SendWay } from '../data/schema';

export type ShelfItem = {
  id: string;
  kind: ItemKind;
  title: string;
  author: string;
  format: string;
  state: ReadingState;
  addedAt: string;
  finishedAt: string | null;
};

export const stateNames = {
  'to-read': 'To read',
  reading: 'Reading',
  finished: 'Finished',
} satisfies Record<ReadingState, string>;

export const shelfFilters = ['all', 'to-read', 'reading', 'finished', 'pictures'] as const;
export type ShelfFilter = (typeof shelfFilters)[number];

export const filterNames = {
  all: 'All',
  ...stateNames,
  pictures: 'Pictures',
} satisfies Record<ShelfFilter, string>;

/** What is being read first, then the newest. "ciric" finds "Ćirić". */
export function onShelf<T extends ShelfItem>(
  items: readonly T[],
  filter: ShelfFilter,
  search: string,
): T[] {
  const words = normalizeSearch(search).split(/\s+/).filter(Boolean);
  return items
    .filter((item) => {
      if (
        filter === 'pictures' ? item.kind !== 'picture' : filter !== 'all' && item.kind !== 'book'
      ) {
        return false;
      }
      if (filter !== 'all' && filter !== 'pictures' && item.state !== filter) return false;
      const text = normalizeSearch(`${item.title} ${item.author}`);
      return words.every((word) => text.includes(word));
    })
    .sort(
      (a, b) =>
        Number(b.kind === 'book' && b.state === 'reading') -
          Number(a.kind === 'book' && a.state === 'reading') || b.addedAt.localeCompare(a.addedAt),
    );
}

const resultText = {
  sent: 'On the Picco',
  taken: 'On the Picco',
  unsure: 'Check the Picco',
  waiting: 'Waiting for the Picco',
} satisfies Record<SendResult, string>;

const wayText = { wifi: 'Wi-Fi', cloud: 'cloud' } satisfies Record<SendWay, string>;

/** Pages of a list that moved between two requests can hold a row twice, and a list needs one of each. */
export const uniqueById = <T extends { id: string }>(rows: readonly T[]): T[] => [
  ...new Map(rows.map((row) => [row.id, row])).values(),
];

/** "On the Picco · sent over Wi-Fi". */
export const sendText = ({ way, result }: { way: SendWay; result: SendResult }): string =>
  `${resultText[result]} · ${way === 'wifi' ? 'over' : 'through the'} ${wayText[way]}`;
