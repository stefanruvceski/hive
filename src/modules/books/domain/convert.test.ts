import { strToU8 } from 'fflate';

import { convert, type Converted, pictureType, unpackFb2 } from './convert';
import { sourceOf, zipOf } from './testing/bytes';

const chapters = (book: Converted) => book.chapters((name) => name);

describe('plain text', () => {
  it('joins lines cut at a fixed width and splits at chapter lines', () => {
    const text =
      'Uvod u\r\npriču.\r\n\r\nGLAVA PRVA\r\n\r\nBio jednom\r\njedan <kralj>.\r\n\r\nGlava 2. Povratak\r\n\r\nKraj.';
    expect(chapters(convert('txt', strToU8(text)))).toEqual([
      { title: null, body: '<p>Uvod u priču.</p>' },
      { title: 'GLAVA PRVA', body: '<h2>GLAVA PRVA</h2>\n<p>Bio jednom jedan &lt;kralj&gt;.</p>' },
      { title: 'Glava 2. Povratak', body: '<h2>Glava 2. Povratak</h2>\n<p>Kraj.</p>' },
    ]);
  });

  it('takes each line for a paragraph when nothing separates them, and cuts very long parts', () => {
    const lines = Array.from(
      { length: 2000 },
      (_, at) => `Line ${at} of a book without any chapters.`,
    );
    const parts = chapters(convert('txt', strToU8(lines.join('\n'))));
    expect(parts.length).toBeGreaterThan(1);
    expect(
      parts[0]?.body.startsWith('<p>Line 0 of a book without any chapters.</p>\n<p>Line 1 '),
    ).toBe(true);
  });

  it('has nothing to say about an empty file', () => {
    expect(chapters(convert('txt', strToU8(' \n\n ')))).toEqual([]);
  });
});

it('keeps only clean tags of a web page', () => {
  const page = `<html lang="sr"><head><title>Vest &amp; dan</title><style>p{}</style></head><body onload="x()">
    <nav>Meni</nav><script>alert("</p>")</script><h1>Naslov</h1><div>Prvi <a href="javascript:x">link</a><br>red</div>
    <iframe src="https://example.com"></iframe><img src="https://example.com/a.jpg"><ul><li>jedan<li>dva</ul>
    <h1>Drugi</h1><p onclick="y()">Kraj</body></html>`;
  const book = convert('html', strToU8(page));
  expect(book).toMatchObject({ title: 'Vest & dan', language: 'sr' });
  const [before, first, second] = chapters(book);
  expect(before?.body).toBe('<p>Meni</p>');
  expect(first).toEqual({
    title: 'Naslov',
    body: '<h1>Naslov</h1>\n<p>Prvi link<br/>red</p>\n<ul><li>jedan</li><li>dva</li></ul>',
  });
  expect(second).toEqual({ title: 'Drugi', body: '<h1>Drugi</h1>\n<p>Kraj</p>' });
});

it('reads Markdown', () => {
  const notes =
    '# Beleške\n\nOvo je **važno** i *lepo*, `a < b`.\nIsti pasus.\n\n- prvo\n- drugo\n  nastavak\n\n1. jedan\n\n> citat\n\n---\n\n```\nkod <b>\n```\n\nsnake_case_name i [link](https://x.y) ostaju';
  expect(chapters(convert('md', strToU8(notes)))).toEqual([
    {
      title: 'Beleške',
      body: [
        '<h1>Beleške</h1>',
        '<p>Ovo je <strong>važno</strong> i <em>lepo</em>, <code>a &lt; b</code>. Isti pasus.</p>',
        '<ul><li>prvo</li><li>drugo nastavak</li></ul>',
        '<ol><li>jedan</li></ol>',
        '<blockquote><p>citat</p></blockquote>',
        '<hr/>',
        '<pre>kod &lt;b&gt;</pre>',
        '<p>snake_case_name i link ostaju</p>',
      ].join('\n'),
    },
  ]);
});

describe('FB2', () => {
  const jpg = btoa(String.fromCharCode(0xff, 0xd8, 0xff, 9));
  const fb2 = `<?xml version="1.0" encoding="utf-8"?><FictionBook xmlns:l="http://www.w3.org/1999/xlink"><description><title-info>
    <author><first-name>Ivo</first-name><last-name>Andrić</last-name></author><book-title>Na Drini</book-title><lang>sr</lang>
    <coverpage><image l:href="#c.jpg"/></coverpage></title-info></description>
    <body><section><title><p>Glava</p><p>prva</p></title><p>Tekst <emphasis>mostа</emphasis>.</p><empty-line/><image l:href="#c.jpg"/></section>
    <section><p>Bez naslova</p></section></body>
    <body name="notes"><section><p>Beleška</p></section></body><binary id="c.jpg" content-type="image/jpeg">${jpg}</binary><binary id="x">AAAA</binary></FictionBook>`;

  it.each([
    ['as it is', async () => strToU8(fb2)],
    ['in a ZIP', () => unpackFb2(sourceOf(zipOf({ 'book.fb2': fb2 })))],
  ])('is read %s', async (_name, bytes) => {
    const book = convert('fb2', await bytes());
    expect(book).toMatchObject({
      title: 'Na Drini',
      author: 'Ivo Andrić',
      language: 'sr',
      cover: 'c.jpg',
    });
    expect([...book.pictures.keys()]).toEqual(['c.jpg']);
    const parts = book.chapters((name) => (name === 'c.jpg' ? 'p1.jpg' : null));
    expect(parts.map(({ title }) => title)).toEqual(['Glava prva', null, null]);
    expect(parts[0]?.body).toContain('Tekst <em>mostа</em>.');
    expect(parts[0]?.body).toContain('<img src="p1.jpg" alt=""/>');
  });

  it('is refused when it is not one, or its ZIP holds more', async () => {
    expect(() => convert('fb2', strToU8('<html/>'))).toThrow('damaged');
    const two = sourceOf(zipOf({ 'a.fb2': 'a', 'b.fb2': 'b' }));
    await expect(unpackFb2(two)).rejects.toThrow('damaged');
  });
});

it('knows the pictures a book can hold', () => {
  expect(pictureType(Uint8Array.of(0x89, 0x50))).toBe('png');
  expect(pictureType(Uint8Array.of(0x47, 0x49, 0x46))).toBe('gif');
  expect(pictureType(Uint8Array.of(1, 2))).toBeNull();
});

it('stays fast on text and Markdown made to be slow', () => {
  const started = Date.now();
  chapters(convert('txt', strToU8(`a${' '.repeat(100_000)}b`)));
  chapters(convert('html', strToU8('<h3>x</h3>'.repeat(20_000))));
  for (const mark of ['**a ', '[a', '`a', '# '.padEnd(9, '#') + 'x\n', '![', '_a ']) {
    chapters(convert('md', strToU8(mark.repeat(10_000))));
  }
  chapters(convert('md', strToU8(`# a${' '.repeat(50_000)}b${'#'.repeat(50_000)}c`)));
  expect(Date.now() - started).toBeLessThan(4000);
});
