// A small, forgiving reader for XML and HTML: enough for a book's description, a catalog, FB2 and web
// pages, which are often not well formed. It never fetches anything and knows no DTDs, so there is
// nothing in a file that could make it reach out, and a limit keeps it from filling the memory. Pure; tested in xml.test.ts.

import { BookError } from './problems';
import { decodePage } from './text-encoding';

export type XmlNode = {
  /** Without its namespace prefix, in small letters: `dc:Title` is `title`. */
  name: string;
  attributes: Readonly<Record<string, string>>;
  children: readonly (XmlNode | string)[];
};

const named: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  shy: '\u00ad',
  copy: '©',
  reg: '®',
  trade: '™',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  laquo: '«',
  raquo: '»',
  bull: '•',
  middot: '·',
  deg: '°',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  aacute: 'á',
  ouml: 'ö',
  uuml: 'ü',
  auml: 'ä',
  szlig: 'ß',
  ccedil: 'ç',
  scaron: 'š',
};

/** `&amp;`, `&#382;` and `&#x17E;` as the letters they stand for; anything else stays as it is. */
export function decodeEntities(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, body: string) => {
    if (!body.startsWith('#')) return named[body.toLowerCase()] ?? all;
    const code = /^#x/i.test(body) ? parseInt(body.slice(2), 16) : Number(body.slice(1));
    // Old pages mean Windows' own letters by these, as every browser knows.
    if (code >= 0x80 && code < 0xa0) return decodePage(Uint8Array.of(code), 1252);
    const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
    return valid ? String.fromCodePoint(code) : '';
  });
}

const localName = (name: string) => name.slice(name.lastIndexOf(':') + 1).toLowerCase();

/** More than any real tag has. */
const MAX_ATTRIBUTES = 200;
const ATTRIBUTE = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

function attributesOf(text: string): Record<string, string> {
  const all: Record<string, string> = {};
  let count = 0;
  for (const [, name = '', double, single, bare] of text.matchAll(ATTRIBUTE)) {
    count += 1;
    if (count > MAX_ATTRIBUTES) break;
    all[localName(name)] = decodeEntities(double ?? single ?? bare ?? '');
  }
  return all;
}

/** HTML tags that never have an end tag. */
const empty = new Set(['br', 'hr', 'img', 'meta', 'link', 'input', 'col', 'wbr', 'area', 'base']);
/** Their content is text whatever it looks like. */
const raw = new Set(['script', 'style']);
/** In HTML one of these ends an open paragraph. */
const blocks = new Set(
  'p div h1 h2 h3 h4 h5 h6 ul ol li table blockquote pre hr section article pagebreak'.split(' '),
);
const MAX_DEPTH = 200;
/** Tags and pieces of text. A long novel has some ten thousand; each takes a hundred bytes or more. */
const MAX_NODES = 500_000;

type Open = { name: string; attributes: Record<string, string>; children: (XmlNode | string)[] };

/** Where the tag that starts at `from` ends, quotes respected; -1 when it never does. */
function endOfTag(text: string, from: number): number {
  let quote = '';
  for (let at = from; at < text.length; at += 1) {
    const letter = text[at];
    if (quote) {
      if (letter === quote) quote = '';
    } else if (letter === '"' || letter === "'") {
      quote = letter;
    } else if (letter === '>') {
      return at;
    }
  }
  return -1;
}

/** What to skip as a whole at `at` (a comment, CDATA, a declaration): its end, and any text in it. */
function skipAt(text: string, at: number): { end: number; text: string } | null {
  const until = (mark: string, start: number) => {
    const end = text.indexOf(mark, start);
    return end < 0 ? text.length : end + mark.length;
  };
  if (text.startsWith('<!--', at)) return { end: until('-->', at + 4), text: '' };
  if (text.startsWith('<![CDATA[', at)) {
    const end = until(']]>', at + 9);
    return { end, text: text.slice(at + 9, Math.max(at + 9, end - 3)) };
  }
  if (text.startsWith('<?', at)) return { end: until('?>', at + 2), text: '' };
  if (text.startsWith('<!', at)) return { end: until('>', at + 2), text: '' };
  return null;
}

/**
 * The whole document as one node named `` with the top elements in it. With `html`, tags may stay
 * open the way browsers allow (`<p>`, `<br>`), and scripts are taken as text.
 */
export function parseXml(text: string, { html = false } = {}): XmlNode {
  const root: Open = { name: '', attributes: {}, children: [] };
  const stack: Open[] = [root];
  const top = () => stack.at(-1) ?? root;
  let nodes = 0;
  const add = (piece: XmlNode | string) => {
    if (piece === '') return;
    nodes += 1;
    if (nodes > MAX_NODES) throw new BookError('too-large');
    top().children.push(piece);
  };
  /** Ends the innermost open `name`, and everything still open in it. */
  const close = (name: string) => {
    const index = stack.findLastIndex((open) => open.name === name);
    if (index > 0) stack.length = index;
  };

  let at = 0;
  while (at < text.length) {
    const start = text.indexOf('<', at);
    if (start < 0) {
      add(decodeEntities(text.slice(at)));
      break;
    }
    add(decodeEntities(text.slice(at, start)));
    const skipped = skipAt(text, start);
    if (skipped) {
      add(skipped.text);
      at = skipped.end;
      continue;
    }
    // "<" that starts no tag ("a < b"): text.
    if (!/[a-z/_]/i.test(text[start + 1] ?? '')) {
      add('<');
      at = start + 1;
      continue;
    }
    const end = endOfTag(text, start + 1);
    if (end < 0) break;
    const inside = text.slice(start + 1, end);
    at = end + 1;
    if (inside.startsWith('/')) {
      close(localName(inside.slice(1).trim()));
      continue;
    }
    const [tag = ''] = /^[^\s/>]+/.exec(inside) ?? [];
    const name = localName(tag);
    if (html && blocks.has(name)) close('p');
    if (html && name === 'li' && top().name === 'li') close('li');
    const node: Open = { name, attributes: attributesOf(inside.slice(tag.length)), children: [] };
    add(node);
    if (html && raw.has(name)) {
      const closing = /<\/(?:script|style)/gi;
      closing.lastIndex = at;
      const after = closing.exec(text)?.index ?? text.length;
      node.children.push(text.slice(at, after));
      stack.push(node);
      at = after;
    } else if (!inside.endsWith('/') && !(html && empty.has(name)) && stack.length < MAX_DEPTH) {
      stack.push(node);
    }
  }
  return root;
}

export const isNode = (child: XmlNode | string): child is XmlNode => typeof child !== 'string';

/** Its elements named `name`, not looking deeper. */
export const childrenOf = (node: XmlNode | undefined, name: string): XmlNode[] =>
  node ? node.children.filter(isNode).filter((child) => child.name === name) : [];

/** The first `name` anywhere inside. */
export function find(node: XmlNode | undefined, name: string): XmlNode | undefined {
  for (const child of node?.children ?? []) {
    if (!isNode(child)) continue;
    if (child.name === name) return child;
    const inside = find(child, name);
    if (inside) return inside;
  }
  return undefined;
}

/** All its text, spaces tidied. */
export function textOf(node: XmlNode | undefined): string {
  const pieces: string[] = [];
  const walk = (one: XmlNode) => {
    for (const child of one.children) {
      if (isNode(child)) walk(child);
      else pieces.push(child);
    }
  };
  if (node) walk(node);
  return pieces.join('').replace(/\s+/g, ' ').trim();
}

/** Text as it may stand in an XML file. Control characters are not allowed there at all. */
export const escapeXml = (text: string): string =>
  text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
