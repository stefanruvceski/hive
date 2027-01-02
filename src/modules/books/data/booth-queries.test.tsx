import { File } from 'expo-file-system';

import { openTestDatabase } from '@/lib/db/testing';
import { testFiles } from '@/lib/db/testing/fake-expo-file-system';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import { forgetBooth, useBoothPage, useMakeBooth } from './booth-queries';
import { itemFile, withSource } from './files';
import { useShelf } from './shelf-queries';
import { BOOTH, ROUNDS, SHOTS } from '../domain/booth';
import { decodePng } from '../domain/png';
import { readEntry, readZip } from '../domain/zip';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-image-manipulator', () => jest.requireActual('./testing/fake-images'));

const make = (stop = new AbortController(), onProgress = jest.fn()) =>
  runMutation(useMakeBooth, { rounds: ROUNDS.min, signal: stop.signal, onProgress });
const waiting = () => [...testFiles.keys()].filter((path) => path.includes('books-ghost'));

beforeEach(async () => {
  testFiles.clear();
  await openTestDatabase();
});

it('makes a book of full pages and puts it on the shelf', async () => {
  const onProgress = jest.fn();
  const id = await make(undefined, onProgress);
  const [item] = await readQuery(useShelf);
  expect(item).toMatchObject({ id, title: 'Foto kabina', author: '', format: 'epub' });
  expect(item?.cover).toBeTruthy();
  const entries = await withSource(itemFile(item?.file ?? ''), async (source) => {
    const zip = await readZip(source);
    const read = async (name: string) => {
      const entry = zip.find((one) => one.name === name);
      return entry ? readEntry(source, entry, 1_000_000) : new Uint8Array();
    };
    return {
      names: zip.map(({ name }) => name),
      first: await read('OEBPS/p1.png'),
      chapter: await read('OEBPS/c1.xhtml'),
      opf: await read('OEBPS/book.opf'),
    };
  });
  // The cover, four shots and a pause for every round, and the end: all in one chapter.
  const pages = 1 + ROUNDS.min * (SHOTS + 1) + 1;
  expect(entries.names.filter((name) => name.endsWith('.png'))).toHaveLength(pages);
  expect(entries.names.filter((name) => /c\d+\.xhtml$/.test(name))).toHaveLength(1);
  const chapter = new TextDecoder().decode(entries.chapter);
  expect(chapter.match(/class="frame"/g)).toHaveLength(pages);
  expect(chapter.indexOf('p1.png')).toBeLessThan(chapter.indexOf(`p${pages}.png`));
  expect(new TextDecoder().decode(entries.opf)).toContain('<dc:language>sr</dc:language>');
  // A page has the shape that fills the reader, taller than half its screen.
  expect(decodePng(entries.first)).toMatchObject(BOOTH);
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
    jest.fn((share: number) => share > 0.2 && stop.abort()),
  );
  await expect(stopping).rejects.toMatchObject({ name: 'AbortError' });
  expect(await readQuery(useShelf)).toEqual([]);
  expect(waiting()).toEqual([]);
});

it('draws a page to look at, and forgets it with the screen', async () => {
  const cover = await readQuery(() => useBoothPage(0));
  const shot = await readQuery(() => useBoothPage(1));
  expect(shot).not.toBe(cover);
  expect(waiting()).toHaveLength(2);
  expect(decodePng(await new File(cover).bytes())).toMatchObject(BOOTH);
  // Another trick's pages are not the booth's to delete.
  testFiles.set('/data/cache/books-ghost/fog.png', 'fog');
  forgetBooth();
  expect(waiting()).toEqual(['/data/cache/books-ghost/fog.png']);
  testFiles.clear();
  expect(forgetBooth).not.toThrow();
});
