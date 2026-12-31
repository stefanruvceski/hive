import { parseAddress, parsePage } from './address';

it.each([
  [' 192.168.1.20 ', '192.168.1.20'],
  ['192.168.1.256', null],
  ['reader.local', null],
  ['192.168.1.20:80', null],
])('%p is the reader at %p', (text, host) => {
  expect(parseAddress(text)).toBe(host);
});

it.each([
  ['example.com/a?b=1', 'https://example.com/a?b=1'],
  ['http://example.com', 'http://example.com/'],
  ['javascript:alert(1)', null],
  ['https://user:pw@example.com', null],
  ['localhost', null],
  ['two words', null],
  ['', null],
])('%p is the page %p', (text, url) => {
  expect(parsePage(text)).toBe(url);
});
