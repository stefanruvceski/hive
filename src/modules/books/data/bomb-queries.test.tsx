import { openTestDatabase } from '@/lib/db/testing';
import { testFiles } from '@/lib/db/testing/fake-expo-file-system';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';

import { rememberedManual, rememberManual, useMakeBombManual } from './bomb-queries';
import { itemFile, withSource } from './files';
import { useShelf } from './shelf-queries';
import { manualOf, sheetsOf } from '../domain/bomb-manual';
import { drawBombPage, PAGE } from '../domain/bomb-pages';
import { decodePng } from '../domain/png';
import { readEntry, readZip } from '../domain/zip';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-image-manipulator', () => jest.requireActual('./testing/fake-images'));

const make = (number: number, stop = new AbortController(), onProgress = jest.fn()) =>
  runMutation(useMakeBombManual, { number, signal: stop.signal, onProgress });
const waiting = () => [...testFiles.keys()].filter((path) => path.includes('books-ghost'));

beforeEach(async () => {
  testFiles.clear();
  rememberManual(null);
  await openTestDatabase();
});

it('makes the manual with that number, page by page, and puts it on the shelf', async () => {
  const onProgress = jest.fn();
  const id = await make(47, undefined, onProgress);
  const [item] = await readQuery(useShelf);
  expect(item).toMatchObject({ id, title: 'Bomba: priručnik 47', author: '', format: 'epub' });
  expect(item?.cover).toBeTruthy();
  const sheets = sheetsOf(manualOf(47));
  const entries = await withSource(itemFile(item?.file ?? ''), async (source) => {
    const zip = await readZip(source);
    const read = async (name: string) => {
      const entry = zip.find((one) => one.name === name);
      return entry ? readEntry(source, entry, 1_000_000) : new Uint8Array();
    };
    return {
      names: zip.map(({ name }) => name),
      wires: await read('OEBPS/p4.png'),
      chapter: await read('OEBPS/c1.xhtml'),
      opf: await read('OEBPS/book.opf'),
    };
  });
  // Every page a picture, all in one chapter, in the order of the index.
  expect(entries.names.filter((name) => name.endsWith('.png'))).toHaveLength(sheets.length);
  expect(entries.names.filter((name) => /c\d+\.xhtml$/.test(name))).toHaveLength(1);
  const chapter = new TextDecoder().decode(entries.chapter);
  expect(chapter.match(/class="frame"/g)).toHaveLength(sheets.length);
  expect([...chapter.matchAll(/p(\d+)\.png/g)].map(([, page]) => Number(page))).toEqual(
    sheets.map((_, at) => at + 1),
  );
  expect(new TextDecoder().decode(entries.opf)).toContain('<dc:language>sr</dc:language>');
  // The fourth page is the wires of manual 47, as the phone will judge them.
  const wires = decodePng(entries.wires);
  expect(wires).toMatchObject(PAGE);
  const drawn = drawBombPage(sheets[3] ?? { kind: 'end' });
  expect(wires.grey.every((tone, at) => tone === drawn.grey[at])).toBe(true);
  const shares = onProgress.mock.calls.map(([share]) => share);
  expect(shares).toHaveLength(sheets.length);
  expect(shares.at(-1)).toBe(1);
  expect(waiting()).toEqual([]);
  expect(rememberedManual()).toBe(47);
}, 20_000);

it('stops when asked, leaves no book and remembers no number', async () => {
  const stop = new AbortController();
  const stopping = make(
    12,
    stop,
    jest.fn((share: number) => share > 0.2 && stop.abort()),
  );
  await expect(stopping).rejects.toMatchObject({ name: 'AbortError' });
  expect(await readQuery(useShelf)).toEqual([]);
  expect(waiting()).toEqual([]);
  expect(rememberedManual()).toBeNull();
});
