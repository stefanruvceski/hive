import { ReaderConnectionError } from '@/lib/local-reader';
import { TooLargeError } from '@/lib/transfer';

import { BooxError } from './boox';
import { booksErrorText, isCanceled } from './errors';
import { BookError } from './problems';

it.each([
  [new ReaderConnectionError('no-answer'), /before you send it again/],
  [new ReaderConnectionError('unreachable'), /Open Transfer/],
  [new BooxError('sign-in'), /BOOX account again/],
  [new BooxError('unsure'), /before you send it again/],
  [new BookError('protected'), /DRM/],
  [new TooLargeError(), /too large/],
  [new Error('SELECT failed at 10.0.0.1'), /^Something went wrong/],
])('words %s for people', (error, text) => {
  expect(booksErrorText(error)).toMatch(text);
});

it('knows what the user stopped', () => {
  expect(isCanceled(new ReaderConnectionError('canceled'))).toBe(true);
  expect(isCanceled(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe(true);
  expect(isCanceled(new BookError('empty'))).toBe(false);
});
