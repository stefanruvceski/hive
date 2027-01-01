import { notifyManager } from '@tanstack/react-query';
import { launchImageLibraryAsync } from 'expo-image-picker';

import { openTestDatabase } from '@/lib/db/testing';
import { testFiles } from '@/lib/db/testing/fake-expo-file-system';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';
import { deleteKeptFiles } from '@/lib/kept-files';

import { itemFile, withSource } from './files';
import { useAddKeyPhotos, useClearKeyPool, useKeyPool, useMakeKey } from './key-queries';
import { useShelf } from './shelf-queries';
import { pictures } from './testing/fake-images';
import { LAST_KEY } from '../domain/key';
import { drawKeyPage, KEY_PAGE } from '../domain/key-pages';
import { decodePng } from '../domain/png';
import { readEntry, readZip } from '../domain/zip';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-image-manipulator', () => jest.requireActual('./testing/fake-images'));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));

const POOL = '/data/document/kept/books-key/';
const picked = (count: number) => {
  const uris = Array.from({ length: count }, (_, index) => {
    const path = `/data/cache/ImagePicker/${index}.jpg`;
    testFiles.set(path, 'a whole photo');
    return `file://${path}`;
  });
  jest
    .mocked(launchImageLibraryAsync)
    .mockResolvedValue({ canceled: false, assets: uris.map((uri) => ({ uri })) } as never);
};
const inPool = () => [...testFiles.keys()].filter((path) => path.startsWith(POOL));
const inCache = () => [...testFiles.keys()].filter((path) => path.startsWith('/data/cache/'));

// The pool is read from a folder at once, before the hook that asked has been drawn: told in the same
// breath, the answer lands while React is still listening, not a tick after.
beforeAll(() => notifyManager.setScheduler(queueMicrotask));
afterAll(() => notifyManager.setScheduler((tell) => setTimeout(tell, 0)));

beforeEach(async () => {
  jest.clearAllMocks();
  testFiles.clear();
  Object.assign(pictures, { width: 3000, height: 4000, broken: false, steps: [], open: 0 });
  await openTestDatabase();
});

describe('the pool of photos', () => {
  it('keeps small copies of the photos picked, counts them, and forgets them when asked', async () => {
    expect(await readQuery(useKeyPool)).toEqual([]);
    picked(3);
    expect(await runMutation(useAddKeyPhotos, 180)).toEqual({ added: 3, leftOut: 0 });
    expect(launchImageLibraryAsync).toHaveBeenCalledWith({
      mediaTypes: 'images',
      allowsMultipleSelection: true,
      selectionLimit: 180,
    });
    const pool = await readQuery(useKeyPool);
    expect(pool).toHaveLength(3);
    expect(
      pool.every((uri) => /^file:\/\/\/data\/document\/kept\/books-key\/.+\.jpg$/.test(uri)),
    ).toBe(true);
    expect(inPool()).toHaveLength(3);
    // Nothing is left in the cache, the picker's whole photos least of all, and no picture stays open.
    expect(inCache()).toEqual([]);
    expect(pictures.open).toBe(0);

    // More come on top; the pool is kept between games.
    picked(2);
    await runMutation(useAddKeyPhotos, 177);
    expect(await readQuery(useKeyPool)).toHaveLength(5);

    // The shelf's own files are not the pool's to delete.
    testFiles.set('/data/document/kept/books/b1.epub', 'a book');
    await runMutation(useClearKeyPool, undefined);
    expect(await readQuery(useKeyPool)).toEqual([]);
    expect(testFiles.has('/data/document/kept/books/b1.epub')).toBe(true);
  });

  it('takes no more than there is room for, and counts a photo that can not be opened', async () => {
    picked(4);
    expect(await runMutation(useAddKeyPhotos, 2)).toEqual({ added: 2, leftOut: 2 });
    expect(inPool()).toHaveLength(2);
    expect(inCache()).toEqual([]);

    picked(2);
    pictures.broken = true;
    expect(await runMutation(useAddKeyPhotos, 10)).toEqual({ added: 0, leftOut: 2 });
    expect(inPool()).toHaveLength(2);
    expect(inCache()).toEqual([]);
  });

  it('adds nothing when the picker is closed, and goes with "Delete all data"', async () => {
    jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
    expect(await runMutation(useAddKeyPhotos, 10)).toBeNull();
    expect(inPool()).toEqual([]);
    picked(1);
    await runMutation(useAddKeyPhotos, 10);
    deleteKeptFiles();
    expect(await readQuery(useKeyPool)).toEqual([]);
  });
});

describe('the book', () => {
  const make = (stop = new AbortController(), onProgress = jest.fn()) =>
    runMutation(useMakeKey, { signal: stop.signal, onProgress });
  const waiting = () => [...testFiles.keys()].filter((path) => path.includes('books-ghost'));

  it('has every key as a full page, by its number, and stands on the shelf', async () => {
    const onProgress = jest.fn();
    const id = await make(undefined, onProgress);
    const [item] = await readQuery(useShelf);
    expect(item).toMatchObject({ id, title: 'Ključ', author: '', format: 'epub' });
    expect(item?.cover).toBeTruthy();
    const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
    const book = await withSource(itemFile(item?.file ?? ''), async (source) => {
      const zip = await readZip(source);
      const read = async (name: string) => {
        const entry = zip.find((one) => one.name === name);
        return entry ? readEntry(source, entry, 1_000_000) : new Uint8Array();
      };
      return {
        names: zip.map(({ name }) => name),
        // The cover and the rules come first, so key 7 is the ninth picture.
        seven: await read('OEBPS/p9.png'),
        last: await read(`OEBPS/p${LAST_KEY + 2}.png`),
        first: text(await read('OEBPS/c1.xhtml')),
        second: text(await read('OEBPS/c2.xhtml')),
        nav: text(await read('OEBPS/nav.xhtml')),
        opf: text(await read('OEBPS/book.opf')),
      };
    });
    const pages = LAST_KEY + 2;
    expect(book.names.filter((name) => name.endsWith('.png'))).toHaveLength(pages);
    expect(book.names.filter((name) => /c\d+\.xhtml$/.test(name))).toHaveLength(9);
    expect(book.first.match(/class="frame"/g)).toHaveLength(2);
    expect(book.second.match(/class="frame"/g)).toHaveLength(25);
    expect(book.second.indexOf('p3.png')).toBeLessThan(book.second.indexOf('p27.png'));
    // The contents are how a captain jumps to a far key.
    expect(book.nav).toContain('>Ključevi 126–150<');
    expect(book.nav).toContain('>Udvoje 151–175<');
    expect(book.opf).toContain('<dc:language>sr</dc:language>');
    // The page of a number is the very picture the phone's key comes from.
    expect(decodePng(book.seven)).toMatchObject(drawKeyPage({ kind: 'key', number: 7 }));
    expect(decodePng(book.last)).toMatchObject({
      ...KEY_PAGE,
      grey: drawKeyPage({ kind: 'key', number: LAST_KEY }).grey,
    });
    const shares = onProgress.mock.calls.map(([share]) => share);
    expect(shares).toHaveLength(pages);
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(shares.at(-1)).toBe(1);
    expect(waiting()).toEqual([]);
  }, 20_000);

  it('stops when asked and leaves no book', async () => {
    const stop = new AbortController();
    const stopping = make(
      stop,
      jest.fn((share: number) => share > 0.1 && stop.abort()),
    );
    await expect(stopping).rejects.toMatchObject({ name: 'AbortError' });
    expect(await readQuery(useShelf)).toEqual([]);
    expect(waiting()).toEqual([]);
  });
});
