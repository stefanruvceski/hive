// OPDS catalogs: a library, a shop with free books, or the user's own Calibre, at an https address. The
// name and password of a catalog are in the Keystore and go only to that catalog's own server.
import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { asc, eq } from 'drizzle-orm';

import { ApiError, remote } from '@/lib/api';
import { getDb } from '@/lib/db/client';
import { readSecret, writeSecret } from '@/lib/secrets';
import { newId } from '@/utils/ids';
import { isObject, type Json, object } from '@/utils/json';

import { booksKeys } from './keys';
import { booksCatalogs } from './schema';
import {
  absolute,
  type CatalogPage,
  readCatalog,
  readSearchDescription,
  searchUrl,
} from '../domain/opds';

export type Catalog = typeof booksCatalogs.$inferSelect;

/** What the user can be told when a catalog does not open. */
export type CatalogProblem = 'address' | 'sign-in' | 'offline' | 'not-a-catalog';

export class CatalogError extends Error {
  constructor(public readonly problem: CatalogProblem) {
    super(`Catalog: ${problem}`);
    this.name = 'CatalogError';
  }
}

export const catalogProblemText = {
  address: 'Type an address that starts with https://.',
  'sign-in': 'The catalog wants another user name or password.',
  offline: 'Can’t reach this catalog. Check your connection and the address.',
  'not-a-catalog': 'There is no OPDS catalog at this address.',
} satisfies Record<CatalogProblem, string>;

const catalogsQuery = () =>
  queryOptions({
    queryKey: booksKeys.catalogs(),
    queryFn: async (): Promise<Catalog[]> =>
      getDb().select().from(booksCatalogs).orderBy(asc(booksCatalogs.title)).all(),
  });

export const useCatalogs = () => useQuery(catalogsQuery());

async function savedSignIns(): Promise<Json> {
  const saved = await readSecret('books.catalogs');
  if (!saved) return {};
  try {
    return object(JSON.parse(saved));
  } catch {
    return {};
  }
}

async function saveSignIn(id: string, signIn: string | null) {
  const { [id]: _before, ...others } = await savedSignIns();
  const all = signIn ? { ...others, [id]: signIn } : others;
  await writeSecret('books.catalogs', Object.keys(all).length > 0 ? JSON.stringify(all) : null);
}

/** As `Authorization: Basic` wants it: UTF-8, then base64. */
const basic = (user: string, password: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(`${user}:${password}`)));

const origin = (url: string) => new URL(url).origin;

/** The sign-in, but only for the catalog's own server: a feed can link to anywhere. */
export function headersFor(
  url: string,
  catalogUrl: string,
  signIn: unknown,
): Record<string, string> {
  return typeof signIn === 'string' && origin(url) === origin(catalogUrl)
    ? { Authorization: `Basic ${signIn}` }
    : {};
}

const FEED_LIMIT = 4 * 1024 * 1024;

async function get(url: string, headers: Record<string, string>, signal?: AbortSignal) {
  let answer;
  try {
    answer = await remote(url, {
      headers: { Accept: 'application/atom+xml, application/xml;q=0.9, */*;q=0.1', ...headers },
      maxBytes: FEED_LIMIT,
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new CatalogError(error instanceof ApiError ? 'not-a-catalog' : 'offline');
  }
  if (answer.status === 401 || answer.status === 403) throw new CatalogError('sign-in');
  if (answer.status >= 500) throw new CatalogError('offline');
  if (answer.status !== 200) throw new CatalogError('not-a-catalog');
  return answer.text;
}

async function readPage(url: string, headers: Record<string, string>, signal?: AbortSignal) {
  const page = readCatalog(await get(url, headers, signal), url);
  if (!page) throw new CatalogError('not-a-catalog');
  return page;
}

export type NewCatalog = { url: string; user: string; password: string };

/** Opens the catalog first, and keeps it only when that works. */
export function useAddCatalog() {
  const queryClient = useQueryClient();
  return useMutation({
    // The password must not stay behind in the mutation cache.
    gcTime: 0,
    mutationFn: async ({ url, user, password }: NewCatalog) => {
      const typed = url.trim();
      const address = absolute(/^[a-z]+:/i.test(typed) ? typed : `https://${typed}`, 'https://x');
      if (!typed || !address) throw new CatalogError('address');
      const signIn = user.trim() ? basic(user.trim(), password) : null;
      const page = await readPage(address, headersFor(address, address, signIn));
      const known = getDb()
        .select()
        .from(booksCatalogs)
        .where(eq(booksCatalogs.url, address))
        .get();
      const id = known?.id ?? newId();
      // The sign-in first: a catalog without one would only fail.
      await saveSignIn(id, signIn);
      if (!known) {
        getDb()
          .insert(booksCatalogs)
          .values({
            id,
            url: address,
            title: page.title.slice(0, 100) || new URL(address).host,
            createdAt: new Date().toISOString(),
          })
          .run();
      }
      return id;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.catalogs() }),
  });
}

export function useDeleteCatalog() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      getDb().delete(booksCatalogs).where(eq(booksCatalogs.id, id)).run();
      await saveSignIn(id, null);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: booksKeys.catalogs() }),
  });
}

export type CatalogView = CatalogPage & {
  /** For a download from this page: the sign-in, when the file is on the catalog's own server. */
  headersFor: (url: string) => Record<string, string>;
};

/** Null when the catalog is gone. */
async function openCatalog(id: string) {
  const catalog = getDb().select().from(booksCatalogs).where(eq(booksCatalogs.id, id)).get();
  if (!catalog) return null;
  const signIn = (await savedSignIns())[id];
  return { catalog, headers: (url: string) => headersFor(url, catalog.url, signIn) };
}

const catalogQuery = (id: string, url: string | null) =>
  infiniteQueryOptions({
    queryKey: booksKeys.catalog(id, url),
    queryFn: async ({ pageParam, signal }): Promise<CatalogPage> => {
      const open = await openCatalog(id);
      if (!open) throw new CatalogError('not-a-catalog');
      const address = pageParam ?? url ?? open.catalog.url;
      return readPage(address, open.headers(address), signal);
    },
    initialPageParam: null as string | null,
    getNextPageParam: ({ next }, pages, _last, asked) =>
      // A catalog that points back at a page would never end.
      next && !asked.includes(next) && pages.length < 100 ? next : undefined,
    staleTime: 5 * 60_000,
    retry: false,
  });

/** A page of a catalog: its first one, or the one at `url`. */
export const useCatalogPage = (id: string, url: string | null) =>
  useInfiniteQuery(catalogQuery(id, url));

/** Turns words into the address of the results. */
export function useCatalogSearch(id: string) {
  return useMutation({
    mutationFn: async ({ words, search }: { words: string; search: CatalogPage['search'] }) => {
      if (!search) throw new CatalogError('not-a-catalog');
      if ('template' in search) return searchUrl(search.template, words);
      const open = await openCatalog(id);
      const { description } = search;
      const template = readSearchDescription(
        await get(description, open?.headers(description) ?? {}),
        description,
      );
      if (!template) throw new CatalogError('not-a-catalog');
      return searchUrl(template, words);
    },
  });
}

/** What a download from this catalog has to say about who asks. */
export async function downloadHeaders(id: string, url: string): Promise<Record<string, string>> {
  return (await openCatalog(id))?.headers(url) ?? {};
}

export const isCatalogError = (error: unknown): error is CatalogError =>
  error instanceof CatalogError || (isObject(error) && error['name'] === 'CatalogError');
