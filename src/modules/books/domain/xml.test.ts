import { childrenOf, decodeEntities, escapeXml, find, parseXml, textOf } from './xml';

it('reads names without prefixes, attributes in either quotes, CDATA and entities', () => {
  const root = parseXml(
    `<?xml version="1.0"?><!DOCTYPE x><a:Feed xmlns:a="x" one='1 > 0' two="&quot;2&quot;">
     <!-- <b/> --><dc:Title>Rat &amp; mir &#x10D;&#382;</dc:Title><![CDATA[<raw>]]><empty/></a:Feed>`,
  );
  const feed = find(root, 'feed');
  expect(feed?.attributes).toMatchObject({ one: '1 > 0', two: '"2"' });
  expect(textOf(childrenOf(feed, 'title')[0])).toBe('Rat & mir čž');
  expect(textOf(feed)).toBe('Rat & mir čž<raw>');
  expect(childrenOf(feed, 'empty')).toHaveLength(1);
});

it('forgives HTML what browsers forgive', () => {
  const root = parseXml(
    '<P>one<p>two<br>three<ul><li>a<li>b</ul><script>if (a < b) "</p>"</script></b>after 1 < 2',
    { html: true },
  );
  expect(childrenOf(root, 'p').map(textOf)).toEqual(['one', 'twothree']);
  expect(childrenOf(find(root, 'ul'), 'li').map(textOf)).toEqual(['a', 'b']);
  expect(textOf(root)).toContain('after 1 < 2');
});

it.each([
  ['a tag that never ends', '<a href="'],
  ['a comment that never ends', 'x<!-- y'],
  ['only end tags', '</a></b>'],
  ['nothing', ''],
])('survives %s', (_name, text) => {
  expect(() => parseXml(text)).not.toThrow();
});

it('stops going deeper at some point, and stays fast on hostile input', () => {
  const started = Date.now();
  parseXml('<a>'.repeat(50_000));
  parseXml('<script>'.repeat(20_000), { html: true });
  parseXml('<'.repeat(200_000));
  parseXml(`<a ${'x=" '.repeat(20_000)}`);
  expect(Date.now() - started).toBeLessThan(3000);
});

it('gives up on a file with more tags than any book has', () => {
  expect(() => parseXml('<a/>'.repeat(500_001))).toThrow('too-large');
});

it('decodes only what it knows, and nothing that is not a letter', () => {
  expect(decodeEntities('&nope; &#0; &#xD800; &#x1F4DA; &euro')).toBe('&nope;   📚 &euro');
  // Windows' dash and quotes, by numbers that mean control characters elsewhere.
  expect(decodeEntities('a &#150; &#147;b&#x94;')).toBe('a – “b”');
});

it('writes text that can stand in XML', () => {
  expect(escapeXml('a<b> & "c"\u0000\u0007')).toBe('a&lt;b&gt; &amp; &quot;c&quot;');
});
