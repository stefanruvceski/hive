import { aboutMobi, readMobi, unpackPalmDoc } from './mobi';
import { fromBase64 } from './testing/bytes';
import { azw3, mobi } from './testing/kindle-books';

it.each([
  ['AZW3', azw3],
  ['MOBI', mobi],
])('reads a book made by Calibre (%s)', (_name, file) => {
  const book = readMobi(fromBase64(file));
  expect(book).toMatchObject({ title: 'Mala knjiga', author: 'Ćirić Žika' });
  expect(book.cover && book.pictures.has(book.cover)).toBe(true);

  const chapters = book.chapters((name) => `p${name}`);
  expect(chapters.map(({ title }) => title)).toEqual(['Glava 1', 'Glava 2']);
  expect(chapters[0]?.body).toContain('Čitaj <b>šta</b> &amp; <i>đak</i> žuri.');
  expect(chapters[0]?.body).toContain('Ponovi, ponovi, ponovi, ponovi, ponovi.');
  expect(chapters[1]?.body).toMatch(/Slika: <img src="p\d" alt="[a-z]*"\/>/);
  expect(chapters[1]?.body).toContain('<p>Kraj priče.</p>');
});

const changed = (at: number, value: number) => {
  const bytes = fromBase64(mobi);
  const view = new DataView(bytes.buffer);
  view.setUint16(view.getUint32(78) + at, value);
  return bytes;
};

it.each([azw3, mobi])('tells the title, author and cover without reading the text', (file) => {
  const about = aboutMobi(fromBase64(file));
  expect(about).toMatchObject({ title: 'Mala knjiga', author: 'Ćirić Žika' });
  expect(about.cover?.length).toBeGreaterThan(100);
});

it('says why it can’t read a book', () => {
  expect(() => aboutMobi(changed(0, 17480))).toThrow('packing');
  expect(() => readMobi(changed(12, 2))).toThrow('protected');
  expect(() => readMobi(changed(0, 17480))).toThrow('packing');
  expect(() => readMobi(changed(16, 0))).toThrow('damaged');
  expect(() => readMobi(new Uint8Array(40))).toThrow('damaged');
  expect(() => readMobi(new Uint8Array(200))).toThrow('damaged');
});

it('survives a file cut anywhere', () => {
  const whole = fromBase64(azw3);
  const problems = new Set<string>();
  for (let size = 80; size < whole.length; size += 97) {
    try {
      readMobi(whole.slice(0, size));
    } catch (error) {
      problems.add(String(error));
    }
  }
  expect([...problems]).toEqual(['BookError: Book: damaged']);
});

it('unpacks letters, runs, spaces and repeats', () => {
  // "a", the two bytes of "č", " b" in one byte, then "a" again from five back and on over itself.
  const packed = Uint8Array.of(0x61, 2, 0xc4, 0x8d, 0x62 ^ 0x80, 0x80, (5 << 3) | 2);
  expect(new TextDecoder().decode(unpackPalmDoc(packed))).toBe('ač bač b');
  expect(() => unpackPalmDoc(Uint8Array.of(0x61, 0x80, 0x20))).toThrow('damaged');
});
