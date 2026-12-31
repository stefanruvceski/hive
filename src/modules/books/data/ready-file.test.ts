import { testFiles } from '@/lib/db/testing/fake-expo-file-system';

import { withReadyFile } from './ready-file';
import { pictures } from './testing/fake-images';
import { readEpub } from '../domain/epub-read';
import { fromBase64, sourceOf, zipOf } from '../domain/testing/bytes';
import { mobi } from '../domain/testing/kindle-books';
import { readZip } from '../domain/zip';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-image-manipulator', () => jest.requireActual('./testing/fake-images'));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'cbd6465a-965e-488f-b5b3-4d8954466d84' }));

const jpg = Uint8Array.of(0xff, 0xd8, 0xff, 1);
function item(format: string, content: Uint8Array | string) {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  testFiles.set(
    `/data/document/kept/books/i1.${format}`,
    Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''),
  );
  return { id: 'i1', title: 'Seobe', author: 'Crnjanski', format, file: `i1.${format}` };
}
const cached = () => [...testFiles.keys()].filter((path) => path.startsWith('/data/cache/'));

beforeEach(() => {
  testFiles.clear();
  Object.assign(pictures, { width: 600, height: 900, broken: false, steps: [], open: 0 });
});

it.each(['epub', 'opub'])('sends an %s as it is', async (format) => {
  await withReadyFile(item(format, 'x'), async ({ file, name, type }) => {
    expect(file.uri).toBe(`file:///data/document/kept/books/i1.${format}`);
    expect([name, type]).toEqual([`Seobe - Crnjanski.${format}`, 'book']);
  });
});

it.each([
  ['txt', 'Bio jednom jedan kralj.'],
  ['mobi', fromBase64(mobi)],
])('makes an EPUB of a %s for the send, and no longer', async (format, content) => {
  const about = await withReadyFile(item(format, content), async ({ file, name, extension }) => {
    expect([name, extension]).toEqual(['Seobe - Crnjanski.epub', 'epub']);
    return readEpub(sourceOf(await file.bytes()));
  });
  // What the user calls it, not what the file says.
  expect(about).toMatchObject({ title: 'Seobe', author: 'Crnjanski' });
  expect(cached()).toEqual([]);
});

it('makes the pages of a comic as large as the screen, in their order', async () => {
  Object.assign(pictures, { width: 2000, height: 3000 });
  const names = await withReadyFile(
    item('cbz', zipOf({ '10.jpg': jpg, '2.jpg': jpg, 'info.txt': 'x' })),
    async ({ file }) => (await readZip(sourceOf(await file.bytes()))).map(({ name }) => name),
  );
  expect(names.filter((name) => /\/(?:p|c)\d/.test(name))).toEqual([
    'OEBPS/p1.jpg',
    'OEBPS/c1.xhtml',
    'OEBPS/p2.jpg',
    'OEBPS/c2.xhtml',
  ]);
  expect(pictures.open).toBe(0);
  expect(cached()).toEqual([]);
});

it.each([
  ['pages', () => item('cbz', zipOf({ '1.jpg': jpg }))],
  ['chapters', () => item('txt', 'Bio jednom')],
])('stops between two %s when the user does', async (_name, book) => {
  const stop = new AbortController();
  stop.abort();
  await expect(withReadyFile(book(), async () => undefined, stop.signal)).rejects.toMatchObject({
    name: 'AbortError',
  });
  expect(cached()).toEqual([]);
});

it.each([
  ['wide', 3000, 2000, { resize: { width: 1200, height: 800 } }, { originX: 360, originY: 0 }],
  ['tall', 500, 2000, { resize: { width: 480, height: 1920 } }, { originX: 0, originY: 560 }],
  ['small', 100, 100, { resize: { width: 800, height: 800 } }, { originX: 160, originY: 0 }],
])('cuts the middle out of a %s picture', async (_name, width, height, resize, crop) => {
  Object.assign(pictures, { width, height });
  const picture = item('jpg', jpg);
  const file = await withReadyFile(picture, async ({ file: made, name, type }) => {
    expect([name, type]).toEqual(['Seobe - Crnjanski.opg', 'picture']);
    return made.bytes();
  });
  expect(pictures.steps).toEqual([resize, { crop: { ...crop, width: 480, height: 800 } }]);
  expect(String.fromCharCode(...file.subarray(44, 48))).toBe('BLAG');
  expect(new Set(file.subarray(256, 256 + 96_000))).toEqual(new Set([0xff]));
  expect(pictures.open).toBe(0);
});

it('says when there is nothing to read, and when the file is gone', async () => {
  await expect(withReadyFile(item('txt', ' \n '), async () => undefined)).rejects.toMatchObject({
    problem: 'empty',
  });
  const gone = { id: 'i2', title: 'a', author: '', format: 'epub', file: 'i2.epub' };
  await expect(withReadyFile(gone, async () => undefined)).rejects.toMatchObject({
    problem: 'unknown',
  });
});
