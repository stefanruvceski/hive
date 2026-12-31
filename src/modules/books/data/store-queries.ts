// Books and wallpapers that are free to take: BOOX's own bookstore (out-of-copyright books, no account
// needed) and its wallpapers. What is taken lands on the shelf like any other file.
import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { File } from 'expo-file-system';

import { publicJson } from '@/lib/api';
import { downloadFile } from '@/lib/transfer';
import { object } from '@/utils/json';

import { downloadHeaders } from './catalog-queries';
import { inTemporaryFolder } from './files';
import { booksKeys } from './keys';
import { putOnShelf } from './shelf-queries';
import {
  type Page,
  readBooks,
  readBookUrl,
  readCategories,
  readPictures,
  type StoreBook,
  type StoreCategory,
  type StorePicture,
} from '../domain/boox';
import type { CatalogFile } from '../domain/opds';

const SERVER = 'https://www.booxtiles.com/api/v2/nano';
const DAY_MS = 24 * 60 * 60_000;
const PAGE = 20;
/** The largest book or wallpaper taken from the web. */
const LARGEST = 200 * 1024 * 1024;

/** Some answers are wrapped (`{ data }`), some are not. */
const unwrapped = (answer: unknown): unknown => object(answer)['data'] ?? answer;

const categoriesQuery = () =>
  queryOptions({
    queryKey: booksKeys.store(),
    queryFn: async (): Promise<StoreCategory[]> =>
      readCategories(await publicJson<unknown>(`${SERVER}/bookstore/category?level=4`)),
    // The shelves of the store hardly ever change.
    staleTime: DAY_MS,
  });

export const useStoreCategories = () => useQuery(categoriesQuery());

/** The next page, as long as there are more than were asked for. */
const nextPage = <T>(last: Page<T>, _all: Page<T>[], page: number) =>
  last.items.length > 0 && page * PAGE < last.total ? page + 1 : undefined;

export type StoreSearch = { category: number } | { words: string };

const storeBooksQuery = (search: StoreSearch) =>
  infiniteQueryOptions({
    queryKey: booksKeys.storeBooks(search),
    queryFn: async ({ pageParam }): Promise<Page<StoreBook>> => {
      const what =
        'words' in search
          ? `key_word=${encodeURIComponent(search.words)}`
          : `cid=${search.category}`;
      const address = `${SERVER}/bookstore/search?${what}&page=${pageParam}&page_size=${PAGE}&sort=Popularity`;
      return readBooks(unwrapped(await publicJson<unknown>(address)));
    },
    initialPageParam: 1,
    getNextPageParam: nextPage,
    staleTime: DAY_MS,
  });

export const useStoreBooks = (search: StoreSearch) => useInfiniteQuery(storeBooksQuery(search));

const picturesQuery = () =>
  infiniteQueryOptions({
    queryKey: booksKeys.storePictures(),
    queryFn: async ({ pageParam }): Promise<Page<StorePicture>> =>
      readPictures(
        unwrapped(
          await publicJson<unknown>(`${SERVER}/screenSavers?page=${pageParam}&pageSize=${PAGE}`),
        ),
      ),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    staleTime: DAY_MS,
  });

export const useStorePictures = () => useInfiniteQuery(picturesQuery());

/** What to take, and what the place it is from calls it. */
export type Find = { title: string; author: string } & (
  | { from: 'store'; id: string }
  | { from: 'wallpapers'; url: string }
  | { from: 'catalog'; catalog: string; file: CatalogFile }
);

async function addressOf(find: Find): Promise<{ url: string; name: string }> {
  switch (find.from) {
    case 'store': {
      const book = await publicJson<unknown>(
        `${SERVER}/bookstore/books/${encodeURIComponent(find.id)}`,
      );
      return { url: readBookUrl(unwrapped(book)), name: 'book.epub' };
    }
    case 'wallpapers':
      return { url: find.url, name: 'picture' };
    case 'catalog':
      return { url: find.file.url, name: `book.${find.file.format}` };
  }
}

/** Downloads one and puts it on the shelf; the one that is there already stays as it is. */
export function useTake() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (find: Find) => {
      const { url, name } = await addressOf(find);
      return inTemporaryFolder(async (folder) => {
        const file = await downloadFile(url, new File(folder, name), {
          maxBytes: LARGEST,
          // Asked here: a password must not stay behind in the mutation cache.
          headers: find.from === 'catalog' ? await downloadHeaders(find.catalog, url) : undefined,
        });
        return putOnShelf(file, { title: find.title, author: find.author });
      });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.items() }),
  });
}
