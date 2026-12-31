import { File } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { testFiles, testFileTimes } from '@/lib/db/testing/fake-expo-file-system';

import { deleteItemFiles, deleteStrays, keptNames, shareItemFile, takeIn } from './files';
import { pictures } from './testing/fake-images';
import { FILE_LIMIT } from '../domain/formats';
import { epubOf, fromBase64, zipOf } from '../domain/testing/bytes';
import { azw3 } from '../domain/testing/kindle-books';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('expo-file-system', () => jest.requireActual('@/lib/db/testing/fake-expo-file-system'));
jest.mock('expo-image-manipulator', () => jest.requireActual('./testing/fake-images'));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => undefined) }));

const jpg = Uint8Array.of(0xff, 0xd8, 0xff, 1);
const epub = epubOf(
  '<metadata><dc:title>Seobe</dc:title><dc:creator>Crnjanski</dc:creator></metadata><manifest><item id="cover" href="c.jpg" media-type="image/jpeg"/></manifest>',
  { 'OPS/c.jpg': jpg },
);

const latin1 = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
/** A file somewhere outside of Hive. */
function outside(name: string, content: Uint8Array | string): File {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  testFiles.set(`/downloads/${name}`, latin1(bytes));
  return new File(`/downloads/${name}`);
}
const cached = () => [...testFiles.keys()].filter((path) => path.startsWith('/data/cache/'));
const none = () => null;

beforeEach(() => {
  testFiles.clear();
  Object.assign(pictures, { width: 600, height: 900, broken: false, steps: [], open: 0 });
});

it('takes a book in with its title, author and a small cover, and leaves the original alone', async () => {
  const result = await takeIn(outside('x1.epub', epub), none);
  if (!('added' in result)) throw new Error('not added');
  const { added } = result;

  expect(added).toMatchObject({
    kind: 'book',
    title: 'Seobe',
    author: 'Crnjanski',
    format: 'epub',
    file: `${added.id}.epub`,
    cover: `${added.id}.cover.jpg`,
    size: epub.length,
    digest: expect.stringMatching(/^[\da-f]{64}$/),
  });
  expect([...keptNames()].sort()).toEqual([added.cover, added.file].sort());
  expect(testFiles.has('/downloads/x1.epub')).toBe(true);
  // Nothing of the work stays behind, neither files nor pixels.
  expect(cached()).toEqual([]);
  expect(pictures.open).toBe(0);
});

it.each([
  [
    'a Kindle book',
    'b.azw3',
    fromBase64(azw3),
    { format: 'mobi', title: 'Mala knjiga', author: 'Ćirić Žika' },
  ],
  [
    'a text',
    'Na_Drini.txt',
    'Bio jednom',
    { format: 'txt', title: 'Na Drini', author: '', cover: null },
  ],
  [
    'a web page',
    'p.html',
    '<html><head><title>Vest</title></head></html>',
    { format: 'html', title: 'Vest' },
  ],
  [
    'a comic',
    'Alan Ford.cbz',
    zipOf({ '2.jpg': jpg, '1.jpg': jpg }),
    { format: 'cbz', title: 'Alan Ford', cover: expect.any(String) },
  ],
  [
    'an FB2',
    'a.fb2',
    '<FictionBook><description><title-info><book-title>Prokleta avlija</book-title></title-info></description></FictionBook>',
    { format: 'fb2', title: 'Prokleta avlija' },
  ],
  [
    'an FB2 in a ZIP',
    'a.fb2.zip',
    zipOf({
      'a.fb2':
        '<FictionBook><description><title-info><book-title>Prokleta avlija</book-title></title-info></description></FictionBook>',
    }),
    { format: 'fb2', title: 'Prokleta avlija' },
  ],
  [
    'a picture',
    'zid.jpg',
    jpg,
    { format: 'jpg', kind: 'picture', title: 'zid', cover: expect.any(String) },
  ],
])('knows %s by what is in it', async (_name, name, content, expected) => {
  await expect(takeIn(outside(name, content), none)).resolves.toMatchObject({ added: expected });
});

it('does not keep the same file twice', async () => {
  testFiles.set('/data/document/kept/books/item-1.epub', latin1(epub));
  const known = () => ({ id: 'item-1', file: 'item-1.epub' });
  await expect(takeIn(outside('again.epub', epub), known)).resolves.toEqual({ already: 'item-1' });
  expect([...keptNames()]).toEqual(['item-1.epub']);
});

it('gives a book that lost its file the file back, under its own id', async () => {
  const known = () => ({ id: 'item-1', file: 'item-1.epub' });
  await expect(takeIn(outside('again.epub', epub), known)).resolves.toMatchObject({
    added: { id: 'item-1', file: 'item-1.epub', cover: 'item-1.cover.jpg' },
  });
  expect([...keptNames()].sort()).toEqual(['item-1.cover.jpg', 'item-1.epub']);
});

it('refuses a file that is too large before it copies anything', async () => {
  const file = outside('large.epub', 'x');
  const copy = jest.spyOn(file, 'copy');
  jest.spyOn(file, 'size', 'get').mockReturnValue(FILE_LIMIT + 1);
  await expect(takeIn(file, none)).rejects.toMatchObject({ problem: 'too-large' });
  expect(copy).not.toHaveBeenCalled();
});

it('shares a copy under a name every phone can open', async () => {
  testFiles.set('/data/document/kept/books/b1.epub', 'x');
  await shareItemFile('b1.epub', 'Dina [Retail] ^2 – Žižek.epub');
  expect(shareAsync).toHaveBeenCalledWith(
    'file:///data/cache/books-shared/Dina  Retail   2   Žižek.epub',
  );
});

it.each([
  ['nothing in it', 'a.epub', new Uint8Array(), 'empty'],
  ['a PDF', 'a.pdf', '%PDF-1.7', 'unknown'],
  ['some other ZIP', 'a.zip', zipOf({ 'a.docx': 'x' }), 'unknown'],
  ['a cut EPUB', 'a.epub', epub.slice(0, 200), 'damaged'],
  [
    'copy protection',
    'a.epub',
    epubOf('<metadata/>', { 'META-INF/rights.xml': '<r/>' }),
    'protected',
  ],
])('refuses %s, and leaves nothing behind', async (_name, name, content, problem) => {
  await expect(takeIn(outside(name, content), none)).rejects.toMatchObject({ problem });
  expect(keptNames().size).toBe(0);
  expect(cached()).toEqual([]);
});

it('keeps a book whose cover is broken, but not a broken picture', async () => {
  pictures.broken = true;
  await expect(takeIn(outside('a.epub', epub), none)).resolves.toMatchObject({
    added: { cover: null },
  });
  await expect(takeIn(outside('a.jpg', jpg), none)).rejects.toMatchObject({ problem: 'damaged' });
});

it('sweeps away files nobody has', async () => {
  const result = await takeIn(outside('a.epub', epub), none);
  if (!('added' in result)) throw new Error('not added');
  const { file, cover } = result.added;
  const now = Date.now();
  testFiles.set('/data/document/kept/books/stray.epub', 'x');
  // Its row comes in a moment.
  testFiles.set('/data/document/kept/books/new.epub', 'x');
  testFileTimes.set('/data/document/kept/books/new.epub', now - 1000);
  deleteStrays(new Set([file, cover ?? '']), now);
  expect([...keptNames()].sort()).toEqual([cover, file, 'new.epub'].sort());
  deleteItemFiles([file, cover, null, 'new.epub', 'gone.epub']);
  expect(keptNames().size).toBe(0);
});
