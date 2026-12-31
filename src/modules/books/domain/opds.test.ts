import { absolute, readCatalog, readSearchDescription, searchUrl } from './opds';

const base = 'https://books.example.com/opds/new?x=1';
const link = (rel: string, href: string, type: string) =>
  `<link rel="${rel}" href="${href}" type="${type}"/>`;
const acquisition = 'http://opds-spec.org/acquisition';
const atom = 'application/atom+xml;profile=opds-catalog';

const feed = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Library</title>
  ${link('self', '/opds', atom)}${link('next', '/opds?page=2', atom)}${link('search', '/search/{searchTerms}/{startPage?}', atom)}
  <entry><id>1</id><title>Seobe</title><author><name>Crnjanski</name></author><author><name>B</name></author>
    ${link(acquisition, '/get/1.mobi', 'application/x-mobipocket-ebook')}${link(`${acquisition}/open-access`, 'http://books.example.com/get/1.epub', 'application/epub+zip')}
    ${link('http://opds-spec.org/image/thumbnail', '../cover/1.jpg', 'image/jpeg')}</entry>
  <entry><id>1</id><title>Seobe again</title>${link(acquisition, '/x.epub', 'application/epub+zip')}</entry>
  <entry><id>2</id><title>To buy</title>${link(`${acquisition}/buy`, '/buy/2', 'application/epub+zip')}</entry>
  <entry><id>3</id><title>Only PDF</title>${link(acquisition, '/3.pdf', 'application/pdf')}</entry>
  <entry><id>4</id><title>By author</title>${link('subsection', 'authors', atom)}</entry></feed>`;

it('reads books, shelves, the next page and the search', () => {
  expect(readCatalog(feed, base)).toEqual({
    title: 'Library',
    next: 'https://books.example.com/opds?page=2',
    search: { template: 'https://books.example.com/search/{searchTerms}/' },
    entries: [
      {
        id: '1',
        title: 'Seobe',
        author: 'Crnjanski, B',
        cover: 'https://books.example.com/cover/1.jpg',
        opens: null,
        files: [
          { url: 'https://books.example.com/get/1.epub', format: 'epub' },
          { url: 'https://books.example.com/get/1.mobi', format: 'mobi' },
        ],
      },
      {
        id: '4',
        title: 'By author',
        author: '',
        cover: null,
        opens: 'https://books.example.com/opds/authors',
        files: [],
      },
    ],
  });
});

it('is not fooled by a web page', () => {
  expect(readCatalog('<html><body>Sign in</body></html>', base)).toBeNull();
});

it('finds the search in a description', () => {
  const page = readCatalog(
    `<feed>${link('search', '/osd.xml', 'application/opensearchdescription+xml')}</feed>`,
    base,
  );
  expect(page?.search).toEqual({ description: 'https://books.example.com/osd.xml' });
  const description = `<OpenSearchDescription><Url type="text/html" template="/no"/><Url type="application/atom+xml" template="/find?q={searchTerms}&amp;page={startPage?}"/></OpenSearchDescription>`;
  const template = readSearchDescription(description, base);
  expect(searchUrl(template ?? '', 'rat & mir')).toBe(
    'https://books.example.com/find?q=rat%20%26%20mir&page=',
  );
  expect(readSearchDescription('<OpenSearchDescription/>', base)).toBeNull();
});

it.each([
  ['http://a.com/b', 'https://a.com/b'],
  ['c', 'https://books.example.com/opds/c'],
  ['javascript:alert(1)', null],
  ['data:image/png;base64,AA', null],
  ['file:///etc/passwd', null],
  [undefined, null],
])('%s is %s', (href, expected) => {
  expect(absolute(href, base)).toBe(expected);
});
