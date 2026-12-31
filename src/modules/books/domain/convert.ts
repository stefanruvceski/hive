// Files the reader can't open, turned into a book it can. Each one gives the same thing: a title, an
// author, chapters and pictures, which the caller writes with `EpubWriter`. Pure; tested in
// convert.test.ts and, against files made by Calibre, in mobi.test.ts.
import { unzipSync } from 'fflate';

import type { Chapter, PictureType } from './epub-write';
import type { BookFormat } from './formats';
import { toChapters } from './html-chapters';
import { markdownToHtml } from './markdown';
import { readMobi } from './mobi';
import { BookError } from './problems';
import { decodeText } from './text-encoding';
import { childrenOf, escapeXml, find, isNode, parseXml, textOf, type XmlNode } from './xml';

export type Picture = { bytes: Uint8Array; type: PictureType };

export type Converted = {
  title: string;
  author: string;
  language: string;
  /** By the name the chapters use; the writer gives them new ones. */
  pictures: ReadonlyMap<string, Picture>;
  cover: string | null;
  /** Called with the final picture names, once the pictures are written. */
  chapters: (nameOf: (picture: string) => string | null) => Chapter[];
};

export function pictureType(bytes: Uint8Array): PictureType | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'png';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'gif';
  return null;
}

const plain = (title: string, chapters: Converted['chapters']): Converted => ({
  title,
  author: '',
  language: '',
  pictures: new Map(),
  cover: null,
  chapters,
});

/** A comic is not here: its pages go one by one (data/ready-file.ts). */
export function convert(format: Exclude<BookFormat, 'epub' | 'opub' | 'cbz'>, bytes: Uint8Array) {
  switch (format) {
    case 'txt':
      return fromText(decodeText(bytes));
    case 'md':
      return fromHtml(markdownToHtml(decodeText(bytes)));
    case 'html':
      return fromHtml(decodeText(bytes));
    case 'fb2':
      return fromFb2(decodeText(unpackFb2(bytes)));
    case 'mobi':
      return readMobi(bytes);
  }
}

// ── Plain text ──────────────────────────────────────────────────────────────────────────────────

/** "Chapter 7", "GLAVA PRVA", "Poglavlje III", "Глава 2", also with a name after it. */
const CHAPTER_LINE =
  /^(?:chapter|part|book|prologue|epilogue|glava|poglavlje|deo|prolog|epilog|глава|поглавље|део|пролог|епилог)(?:[\s.:–-].{0,80})?$/i;
const LONG_CHAPTER = 60_000;

function fromText(text: string): Converted {
  const clean = text.replace(/\r\n?/g, '\n');
  // Lines cut at a fixed width have an empty line between paragraphs; without any, a line is one.
  const gaps = clean.match(/\n[ \t]*\n/g)?.length ?? 0;
  const lines = clean.match(/\n/g)?.length ?? 0;
  const pieces = gaps > 0 && gaps * 40 > lines ? clean.split(/\n[ \t]*\n\s*/) : clean.split('\n');

  const chapters: Chapter[] = [];
  let title: string | null = null;
  let body: string[] = [];
  let size = 0;
  const end = () => {
    if (body.length > 0) chapters.push({ title, body: body.join('\n') });
    title = null;
    body = [];
    size = 0;
  };
  for (const piece of pieces) {
    const paragraph = piece.replace(/\s*\n\s*/g, ' ').trim();
    if (!paragraph) continue;
    if (CHAPTER_LINE.test(paragraph)) {
      end();
      title = paragraph;
      body.push(`<h2>${escapeXml(paragraph)}</h2>`);
      continue;
    }
    body.push(`<p>${escapeXml(paragraph)}</p>`);
    size += paragraph.length;
    if (size > LONG_CHAPTER) end();
  }
  end();
  return plain('', () => chapters);
}

// ── HTML ────────────────────────────────────────────────────────────────────────────────────────

function fromHtml(html: string): Converted {
  const root = parseXml(html, { html: true });
  return {
    ...plain(textOf(find(root, 'title')), () => toChapters(find(root, 'body') ?? root, () => null)),
    language: find(root, 'html')?.attributes['lang'] ?? '',
  };
}

// ── FB2 ─────────────────────────────────────────────────────────────────────────────────────────

const UNPACKED_LIMIT = 64 * 1024 * 1024;

/** An FB2 often comes in a ZIP with nothing else in it. */
function unpackFb2(bytes: Uint8Array): Uint8Array {
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return bytes;
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (originalSize > UNPACKED_LIMIT) throw new BookError('too-large');
      return /\.fb2$/i.test(name);
    },
  });
  const [file] = Object.values(files);
  if (!file) throw new BookError('damaged');
  return file;
}

/** FB2's own tags as HTML's. */
const fb2Tags: Readonly<Record<string, string>> = {
  emphasis: 'em',
  strikethrough: 's',
  subtitle: 'h4',
  cite: 'blockquote',
  epigraph: 'blockquote',
  annotation: 'blockquote',
  v: 'p',
  'text-author': 'p',
  'empty-line': 'br',
  image: 'img',
};

function fb2ToHtml(node: XmlNode, depth: number): XmlNode {
  const name =
    node.name === 'title' ? (depth <= 1 ? 'h2' : 'h3') : (fb2Tags[node.name] ?? node.name);
  const inTitle = node.name === 'title';
  const children = node.children.flatMap((child): (XmlNode | string)[] => {
    if (!isNode(child)) return [child];
    const inner = fb2ToHtml(child, child.name === 'section' ? depth + 1 : depth);
    // The lines of a title are paragraphs there; in a heading they are lines.
    return inTitle && child.name === 'p' ? [...inner.children, ' '] : [inner];
  });
  // The sections right under the body are the chapters, also the ones without a title.
  if (node.name === 'section' && depth === 1) children.unshift(PAGE_BREAK);
  return { name, attributes: node.attributes, children };
}

const PAGE_BREAK: XmlNode = { name: 'pagebreak', attributes: {}, children: [] };

function fromFb2(text: string): Converted {
  const book = find(parseXml(text), 'fictionbook');
  const info = find(book, 'title-info');
  if (!book) throw new BookError('damaged');
  const pictures = new Map<string, Picture>();
  for (const binary of childrenOf(book, 'binary')) {
    const { id } = binary.attributes;
    const bytes = base64(textOf(binary));
    const type = bytes && pictureType(bytes);
    if (id && bytes && type) pictures.set(id, { bytes, type });
  }
  const idOf = (attributes: XmlNode['attributes']) => attributes['href']?.replace(/^#/, '') ?? '';
  const coverImage = find(find(info, 'coverpage'), 'image');
  const cover = coverImage ? idOf(coverImage.attributes) : '';
  return {
    title: textOf(find(info, 'book-title')),
    author: childrenOf(info, 'author')
      .map((author) =>
        ['first-name', 'middle-name', 'last-name']
          .map((part) => textOf(find(author, part)))
          .filter(Boolean)
          .join(' '),
      )
      .filter(Boolean)
      .join(', '),
    language: textOf(find(info, 'lang')),
    pictures,
    cover: pictures.has(cover) ? cover : null,
    chapters: (nameOf) =>
      childrenOf(book, 'body').flatMap((body) =>
        toChapters(fb2ToHtml(body, 0), (attributes) => nameOf(idOf(attributes))),
      ),
  };
}

function base64(text: string): Uint8Array | null {
  try {
    return Uint8Array.from(atob(text.replace(/\s/g, '')), (letter) => letter.charCodeAt(0));
  } catch {
    return null;
  }
}
