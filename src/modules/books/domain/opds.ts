// OPDS: how libraries and Calibre offer their books, as Atom feeds. Pure; tested in opds.test.ts.
import type { BookFormat } from './formats';
import { childrenOf, find, parseXml, textOf, type XmlNode } from './xml';

export type CatalogFile = { url: string; format: BookFormat };
export type CatalogEntry = {
  id: string;
  title: string;
  author: string;
  cover: string | null;
  /** Another list to open, for a shelf rather than a book. */
  opens: string | null;
  /** The book, in the formats Hive can use, the best first. */
  files: CatalogFile[];
};
export type CatalogPage = {
  title: string;
  entries: CatalogEntry[];
  next: string | null;
  /** Where to search: an address with `{searchTerms}`, or the file that says it. */
  search: { template: string } | { description: string } | null;
};

/** By what it is worth to a reader. */
const formats: readonly [RegExp, BookFormat][] = [
  [/^application\/epub\+zip/i, 'epub'],
  [/^application\/(?:x-mobipocket-ebook|vnd\.amazon)/i, 'mobi'],
  [/^application\/(?:x-)?(?:fb2|fictionbook)/i, 'fb2'],
  [/^application\/(?:vnd\.comicbook\+zip|x-cbz)/i, 'cbz'],
  [/^text\/plain/i, 'txt'],
];

/** `href` as a full https address; null for anything that can't be one. */
export function absolute(href: string | undefined, base: string): string | null {
  if (!href) return null;
  try {
    const url = new URL(href, base);
    if (url.protocol === 'http:') url.protocol = 'https:';
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

const linksOf = (node: XmlNode) => childrenOf(node, 'link').map(({ attributes }) => attributes);
const isFeed = (type = '') => /application\/atom\+xml/i.test(type);

function entryOf(entry: XmlNode, base: string): CatalogEntry | null {
  const links = linksOf(entry);
  const title = textOf(childrenOf(entry, 'title')[0]);
  if (!title) return null;
  const files = formats.flatMap(([type, format]) => {
    const link = links.find(
      ({ rel = '', type: given = '' }) =>
        // Books to buy, borrow or subscribe to are not files.
        /opds-spec\.org\/acquisition(?:\/open-access)?$/.test(rel) && type.test(given),
    );
    const url = absolute(link?.['href'], base);
    return url ? [{ url, format }] : [];
  });
  const picture =
    links.find(({ rel = '' }) => /image\/thumbnail$/.test(rel)) ??
    links.find(({ rel = '' }) => /opds-spec\.org\/image$/.test(rel));
  const page = links.find(
    ({ type, rel = '' }) => isFeed(type) && !/^(?:self|alternate|related)$/.test(rel),
  );
  const opens = files.length > 0 ? null : absolute(page?.['href'], base);
  if (files.length === 0 && !opens) return null;
  return {
    id: textOf(childrenOf(entry, 'id')[0]) || (files[0]?.url ?? opens ?? title),
    title,
    author: childrenOf(entry, 'author')
      .map((author) => textOf(find(author, 'name')))
      .filter(Boolean)
      .join(', '),
    // Some catalogs put a small picture into the address itself (`data:`): left out.
    cover: absolute(picture?.['href'], base),
    opens,
    files,
  };
}

/** Null when it is not a catalog. */
export function readCatalog(xml: string, base: string): CatalogPage | null {
  const feed = find(parseXml(xml), 'feed');
  if (!feed) return null;
  const links = linksOf(feed);
  const search = links.find(({ rel }) => rel === 'search');
  const searchUrl = search?.['href'];
  const seen = new Set<string>();
  return {
    title: textOf(childrenOf(feed, 'title')[0]),
    entries: childrenOf(feed, 'entry').flatMap((node) => {
      const entry = entryOf(node, base);
      if (!entry || seen.has(entry.id)) return [];
      seen.add(entry.id);
      return [entry];
    }),
    next: absolute(links.find(({ rel }) => rel === 'next')?.['href'], base),
    search: searchUrl ? searchOf(searchUrl, search['type'], base) : null,
  };
}

function searchOf(href: string, type: string | undefined, base: string): CatalogPage['search'] {
  if (href.includes('{searchTerms')) {
    const template = absolute(protect(href), base);
    return template ? { template: restore(template) } : null;
  }
  const description = absolute(href, base);
  return description && /opensearchdescription/i.test(type ?? '') ? { description } : null;
}

// `URL` would write the braces as %7B, so the word stands in for them on the way through.
const MARK = 'hiveSearchTerms';
// The other parts of a template (`{startPage?}`) are optional and left empty.
const protect = (template: string) =>
  template.replace(/\{searchTerms\??\}/g, MARK).replace(/\{[^}]*\}/g, '');
const restore = (template: string) => template.replaceAll(MARK, '{searchTerms}');

/** The address in an OpenSearch description. */
export function readSearchDescription(xml: string, base: string): string | null {
  const description = find(parseXml(xml), 'opensearchdescription');
  const url = childrenOf(description, 'url').find(({ attributes }) => isFeed(attributes['type']));
  const template = absolute(protect(url?.attributes['template'] ?? ''), base);
  return url?.attributes['template'] && template ? restore(template) : null;
}

export const searchUrl = (template: string, words: string): string =>
  template.replaceAll('{searchTerms}', encodeURIComponent(words));
