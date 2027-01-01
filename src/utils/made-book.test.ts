import { handedOverBook, handOverBook, isMadeBook } from './made-book';

it('hands over the last book only, by its id', () => {
  const first = handOverBook('file:///a.epub');
  expect(handedOverBook(first)).toBe('file:///a.epub');
  const second = handOverBook('file:///b.epub');
  expect(handedOverBook(first)).toBeNull();
  expect(handedOverBook(second)).toBe('file:///b.epub');
  expect(handedOverBook('file:///c.epub')).toBeNull();
  expect([isMadeBook(second), isMadeBook('0b6e-made-1')]).toEqual([true, false]);
});
