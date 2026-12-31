import { File } from 'expo-file-system';

import { publicJson, remote } from '@/lib/api';
import { openTestDatabase } from '@/lib/db/testing';
import { testFiles } from '@/lib/db/testing/fake-expo-file-system';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';
import { downloadFile } from '@/lib/transfer';

import {
  downloadHeaders,
  headersFor,
  useAddCatalog,
  useCatalogPage,
  useCatalogs,
  useCatalogSearch,
  useDeleteCatalog,
} from './catalog-queries';
import { useShelf } from './shelf-queries';
import { useStoreBooks, useStoreCategories, useStorePictures, useTake } from './store-queries';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-image-manipulator', () => jest.requireActual('./testing/fake-images'));
jest.mock('@/lib/transfer', () => ({ downloadFile: jest.fn() }));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  publicJson: jest.fn(),
  remote: jest.fn(),
}));
const mockSecrets = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (name: string) => mockSecrets.get(name) ?? null,
  setItemAsync: async (name: string, value: string) => void mockSecrets.set(name, value),
  deleteItemAsync: async (name: string) => void mockSecrets.delete(name),
}));

const json = jest.mocked(publicJson);
const get = jest.mocked(remote);

beforeEach(async () => {
  jest.resetAllMocks();
  mockSecrets.clear();
  testFiles.clear();
  await openTestDatabase();
  jest.mocked(downloadFile).mockImplementation(async (_url, to) => {
    testFiles.set((to as unknown as { path: string }).path, 'Bio jednom');
    return to as File;
  });
});

describe('the bookstore', () => {
  it('lists its shelves and books, a page at a time', async () => {
    json.mockResolvedValueOnce({ data: [{ id: 4, name: 'Literature', bookCount: 21 }] });
    expect(await readQuery(useStoreCategories)).toMatchObject([{ id: 4, name: 'Literature' }]);

    json.mockResolvedValueOnce({
      result_code: 0,
      data: { total: 21, items: [{ id: 1, name: 'A' }] },
    });
    const { pages } = await readQuery(() => useStoreBooks({ category: 4 }));
    expect(pages[0]).toMatchObject({ total: 21, items: [{ title: 'A' }] });
    expect(json).toHaveBeenLastCalledWith(expect.stringContaining('search?cid=4&page=1&'));
    json.mockResolvedValueOnce({ data: { total: 0, items: [] } });
    await readQuery(() => useStoreBooks({ words: 'rat & mir' }));
    expect(json).toHaveBeenLastCalledWith(expect.stringContaining('key_word=rat%20%26%20mir&'));
    json.mockResolvedValueOnce({ data: { count: 0, items: [] } });
    expect((await readQuery(useStorePictures)).pages).toEqual([{ total: 0, items: [] }]);
  });

  it('puts a book on the shelf under the store’s title, once', async () => {
    const url = 'https://static-us.boox.com/book/a.epub';
    json.mockResolvedValue({ url });
    const find = { from: 'store', id: '30638', title: 'Moby Dick', author: 'Melville' } as const;
    await expect(runMutation(useTake, find)).resolves.toMatchObject({ isNew: true });
    await expect(runMutation(useTake, find)).resolves.toMatchObject({ isNew: false });
    expect(downloadFile).toHaveBeenCalledWith(url, expect.anything(), expect.anything());
    expect(await readQuery(useShelf)).toMatchObject([{ title: 'Moby Dick', author: 'Melville' }]);
    expect([...testFiles.keys()].filter((path) => path.startsWith('/data/cache'))).toEqual([]);
  });
});

describe('a catalog', () => {
  const url = 'https://books.example.com/opds';
  const feed = (body = '') => ({ status: 200, text: `<feed><title>Mine</title>${body}</feed>` });
  const add = (over = {}) =>
    runMutation(useAddCatalog, { url, user: 'me', password: 'pa:ß', ...over });

  it('is kept once it opens, with its sign-in in the Keystore only', async () => {
    get.mockResolvedValue(feed());
    const id = await add({ url: 'books.example.com/opds' });
    expect(await readQuery(useCatalogs)).toMatchObject([{ id, title: 'Mine', url }]);
    const authorization = `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode('me:pa:ß')))}`;
    expect(get.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: authorization });

    // The same address again only changes the sign-in.
    await expect(add({ user: '' })).resolves.toBe(id);
    expect(await downloadHeaders(id, `${url}/1.epub`)).toEqual({});
    await add();
    expect(await downloadHeaders(id, `${url}/1.epub`)).toEqual({ Authorization: authorization });
    expect(await downloadHeaders(id, 'https://elsewhere.example.com/1.epub')).toEqual({});

    await runMutation(useDeleteCatalog, id);
    expect(await readQuery(useCatalogs)).toEqual([]);
    expect(mockSecrets.size).toBe(0);
  });

  it.each([
    ['an address that is not https', { url: 'ftp://x' }, feed(), 'address'],
    ['nothing', { url: ' ' }, feed(), 'address'],
    ['a wrong password', {}, { status: 401, text: '' }, 'sign-in'],
    ['a web page', {}, { status: 200, text: '<html/>' }, 'not-a-catalog'],
    ['a missing page', {}, { status: 404, text: '' }, 'not-a-catalog'],
    ['a server in trouble', {}, { status: 503, text: '' }, 'offline'],
  ])('is not kept for %s', async (_name, over, answer, problem) => {
    get.mockResolvedValue(answer);
    await expect(add(over)).rejects.toMatchObject({ problem });
    expect(await readQuery(useCatalogs)).toEqual([]);
    expect(mockSecrets.size).toBe(0);
  });

  it('opens its pages and searches', async () => {
    get.mockResolvedValue(feed());
    const id = await add();
    get.mockResolvedValue(
      feed(
        '<entry><id>1</id><title>New</title><link rel="subsection" type="application/atom+xml" href="new"/></entry>',
      ),
    );
    const { pages } = await readQuery(() => useCatalogPage(id, null));
    expect(pages[0]?.entries).toMatchObject([
      { title: 'New', opens: 'https://books.example.com/new' },
    ]);

    const search = (from: Parameters<ReturnType<typeof useCatalogSearch>['mutate']>[0]['search']) =>
      runMutation(() => useCatalogSearch(id), { words: 'rat', search: from });
    await expect(search({ template: 'https://x.example.com/?q={searchTerms}' })).resolves.toBe(
      'https://x.example.com/?q=rat',
    );
    get.mockResolvedValue({
      status: 200,
      text: '<OpenSearchDescription><Url type="application/atom+xml" template="/s/{searchTerms}"/></OpenSearchDescription>',
    });
    await expect(search({ description: `${url}/osd` })).resolves.toBe(
      'https://books.example.com/s/rat',
    );
    await expect(search(null)).rejects.toMatchObject({ problem: 'not-a-catalog' });
  });

  it('gives a download its sign-in, without leaving it in the memory of the app', async () => {
    get.mockResolvedValue(feed());
    const catalog = await add();
    const file = { url: 'https://books.example.com/1.epub', format: 'epub' } as const;
    const find = { from: 'catalog', catalog, title: 'A', author: '', file } as const;
    await runMutation(useTake, find);
    expect(jest.mocked(downloadFile).mock.lastCall?.[2].headers).toEqual({
      Authorization: expect.stringMatching(/^Basic /),
    });
    await runMutation(useTake, {
      ...find,
      file: { ...file, url: 'https://cdn.example.com/1.epub' },
    });
    expect(jest.mocked(downloadFile).mock.lastCall?.[2].headers).toEqual({});
  });

  it('shares its sign-in with nobody else', () => {
    expect(headersFor('https://books.example.com/x', url, 'c2VjcmV0')).toEqual({
      Authorization: 'Basic c2VjcmV0',
    });
    expect(headersFor('https://books.example.com:8443/x', url, 'c2VjcmV0')).toEqual({});
    expect(headersFor('https://books.example.com.evil.com/x', url, 'c2VjcmV0')).toEqual({});
    expect(headersFor(url, url, undefined)).toEqual({});
  });
});
