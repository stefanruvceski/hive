import { strToU8 } from 'fflate';

import {
  isFormat,
  kindOf,
  readerName,
  readsItself,
  sniff,
  textFormat,
  titleFromName,
  zipFormat,
} from './formats';
import { fromBase64, zipOf } from './testing/bytes';
import { azw3 } from './testing/kindle-books';

const head = (...values: number[]) =>
  Uint8Array.from([...values, ...new Array<number>(80).fill(1)]);

it.each([
  ['zip', zipOf({ a: 'a' })],
  ['mobi', fromBase64(azw3)],
  ['jpg', head(0xff, 0xd8, 0xff)],
  ['png', head(0x89, 0x50, 0x4e, 0x47)],
  ['gif', strToU8('GIF89a…')],
  ['webp', strToU8('RIFF1234WEBPVP8 ')],
  ['bmp', head(0x42, 0x4d, 1, 1, 1, 1, 0, 0, 0, 0)],
  ['heic', strToU8('\u0000\u0000\u0000\u0018ftypheic\u0000')],
  [null, strToU8('\u0000\u0000\u0000\u0018ftypmp42\u0000')],
  ['text', strToU8('Once upon a time')],
  ['text', Uint8Array.from([0xff, 0xfe, 0x61, 0x00])],
  [null, strToU8('%PDF-1.7')],
  [null, Uint8Array.from([0x7f, 0x45, 0x4c, 0x46, 0, 0, 0])],
  [null, new Uint8Array()],
])('sees %s in the bytes', (expected, bytes) => {
  expect(sniff(bytes)).toBe(expected);
});

it('knows BOOX’s own books', () => {
  const bytes = new Uint8Array(32);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 16, true); // The first table…
  view.setInt32(16, 8, true); // …whose layout is 8 bytes before it…
  view.setUint16(12, 4, true); // …and says that the first field is 4 bytes in.
  bytes.set(strToU8('BFPE'), 20);
  expect(sniff(bytes)).toBe('opub');
  bytes[20] = 0;
  expect(sniff(bytes)).toBeNull();
});

it.each([
  ['<?xml version="1.0"?>\n<FictionBook xmlns="x">', 'a.xml', 'fb2'],
  ['<!-- saved --><!DOCTYPE HTML><html>', 'page', 'html'],
  ['# Title', 'notes.MD', 'md'],
  ['no tag at the start', 'page.htm', 'html'],
  ['Once upon a time', 'story', 'txt'],
])('%s in %s is %s', (start, name, format) => {
  expect(textFormat(start, name)).toBe(format);
});

it.each([
  [['mimetype', 'META-INF/container.xml', 'a.jpg'], 'epub'],
  [['book.fb2'], 'fb2'],
  [['01.jpg', '02.PNG', 'info.xml'], 'cbz'],
  [['__MACOSX/01.jpg', 'a.txt'], null],
  [['a.docx', 'b.docx'], null],
])('a ZIP with %p is %s', (names, format) => {
  expect(zipFormat(names)).toBe(format);
});

it('knows what goes to the reader as it is', () => {
  expect(
    ['epub', 'opub', 'txt', 'mobi'].filter((one) => isFormat(one) && readsItself(one)),
  ).toEqual(['epub', 'opub']);
  expect(kindOf('png')).toBe('picture');
  expect(kindOf('cbz')).toBe('book');
  expect(isFormat('exe')).toBe(false);
});

it('sees through any number of comments, quickly', () => {
  const comments = '<?xml version="1.0"?>\n' + '<!-- a -->\n'.repeat(5000);
  const started = Date.now();
  expect(textFormat(`${comments}<html>`, 'a')).toBe('html');
  expect(textFormat(`${comments}text`, 'a')).toBe('txt');
  expect(textFormat('<!-- never ends', 'a')).toBe('txt');
  expect(Date.now() - started).toBeLessThan(1000);
});

it('makes titles and file names people can read', () => {
  expect(titleFromName('Na_Drini__ćuprija.fb2.zip')).toBe('Na Drini ćuprija');
  expect(titleFromName('.epub')).toBe('Untitled');
  expect(readerName('Rat i mir: I/II', 'Лав "Т"', 'epub')).toBe('Rat i mir I II - Лав Т.epub');
  expect(readerName('..', '', 'epub')).toBe('Book.epub');
  // The native part refuses these: such a book could never be sent.
  expect(readerName('Foo \u0096 Bar\ud800', '', 'epub')).toBe('Foo Bar.epub');
  const long = readerName('Ж'.repeat(300), '', 'epub');
  expect(new TextEncoder().encode(long).length).toBeLessThanOrEqual(125);
  expect(long).not.toContain('\ufffd');
});
