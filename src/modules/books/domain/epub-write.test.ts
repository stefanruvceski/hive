import { strFromU8, unzipSync } from 'fflate';

import { EpubWriter } from '@/utils/epub-write';

import { readEpub } from './epub-read';
import { joined, sourceOf } from './testing/bytes';
import { find, parseXml, textOf } from './xml';

const jpg = Uint8Array.of(0xff, 0xd8, 0xff, 1, 2, 3);
const ID = 'urn:uuid:cbd6465a-965e-488f-b5b3-4d8954466d84';

function write(build: (writer: EpubWriter) => void) {
  const pieces: Uint8Array[] = [];
  const writer = new EpubWriter((bytes) => pieces.push(bytes));
  build(writer);
  writer.finish({ id: ID, title: 'Rat & mir', author: 'L. <T>', language: 'sr' });
  return joined(pieces);
}

it('makes a book another reader opens: contents, pictures, cover', async () => {
  const file = write((writer) => {
    const cover = writer.addPicture(jpg, 'jpg', true);
    writer.addChapter({ title: null, body: `<p><img src="${cover}" alt=""/></p>` });
    writer.addChapter({ title: 'Glava 1 & 2', body: '<p>Čitaj.</p>' });
  });

  await expect(readEpub(sourceOf(file))).resolves.toMatchObject({
    title: 'Rat & mir',
    author: 'L. <T>',
    cover: { name: 'OEBPS/p1.jpg' },
  });
  const files = unzipSync(file);
  // Readers look for the first name at a fixed place.
  expect(Object.keys(files)[0]).toBe('mimetype');
  expect(strFromU8(file.subarray(30, 58))).toBe('mimetypeapplication/epub+zip');
  const chapter = parseXml(strFromU8(files['OEBPS/c2.xhtml'] ?? new Uint8Array()));
  expect(textOf(find(chapter, 'body'))).toBe('Čitaj.');
  const untitled = parseXml(strFromU8(files['OEBPS/c1.xhtml'] ?? new Uint8Array()));
  expect(textOf(find(untitled, 'title'))).toBe('1');
  // The chapter without a title is in the book, not in its contents.
  const contents = parseXml(strFromU8(files['OEBPS/toc.ncx'] ?? new Uint8Array()));
  expect(textOf(find(contents, 'navmap'))).toBe('Glava 1 & 2');
  expect(strFromU8(files['OEBPS/book.opf'] ?? new Uint8Array())).toContain(
    '<itemref idref="c1"/><itemref idref="c2"/>',
  );
});

it('gives the same bytes for the same book, and always a contents page', () => {
  const build = (writer: EpubWriter) => writer.addChapter({ title: null, body: '<p>a</p>' });
  const file = write(build);
  expect(write(build)).toEqual(file);
  const contents = strFromU8(unzipSync(file)['OEBPS/nav.xhtml'] ?? new Uint8Array());
  expect(contents).toContain('<a href="c1.xhtml">Rat &amp; mir</a>');
});

it('puts full pages one after the other in one chapter, a picture twice when asked', () => {
  const file = write((writer) => {
    const [a, b] = [writer.addPicture(jpg, 'jpg'), writer.addPicture(jpg, 'jpg')];
    writer.addFrames([a, b, a]);
  });
  const files = unzipSync(file);
  const chapter = strFromU8(files['OEBPS/c1.xhtml'] ?? new Uint8Array());
  expect([...chapter.matchAll(/src="([^"]+)"/g)].map(([, name]) => name)).toEqual([
    'p1.jpg',
    'p2.jpg',
    'p1.jpg',
  ]);
  expect(Object.keys(files).filter((name) => name.endsWith('.jpg'))).toHaveLength(2);
});

it('puts full pages with a title in the table of contents, and leaves the others out', () => {
  const file = write((writer) => {
    const picture = writer.addPicture(jpg, 'jpg');
    writer.addFrames([picture]);
    writer.addFrames([picture, picture], 'Ključevi 1–25');
  });
  const files = unzipSync(file);
  const text = (name: string) => strFromU8(files[name] ?? new Uint8Array());
  expect(text('OEBPS/c2.xhtml').match(/class="frame"/g)).toHaveLength(2);
  expect(text('OEBPS/c2.xhtml')).toContain('<title>Ključevi 1–25</title>');
  expect([...text('OEBPS/nav.xhtml').matchAll(/<li><a href="([^"]+)">([^<]+)</g)]).toEqual([
    expect.arrayContaining(['c2.xhtml', 'Ključevi 1–25']),
  ]);
});

it('lets each piece go as it comes', () => {
  let written = 0;
  const writer = new EpubWriter((bytes) => {
    written += bytes.length;
  });
  expect(writer.isEmpty).toBe(true);
  writer.addPicture(new Uint8Array(50_000), 'png');
  expect(written).toBeGreaterThan(50_000);
});
