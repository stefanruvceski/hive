// What to tell the user when something did not happen. Pure; tested in errors.test.ts.
import { ReaderConnectionError, type ReaderErrorKind } from '@/lib/local-reader';
import { TooLargeError } from '@/lib/transfer';

import { BooxError, booxProblemText } from './boox';
import { BookError, problemText } from './problems';

const readerText = {
  unreachable:
    'The Picco does not answer. Open Transfer on it, and check that it is on the same Wi-Fi as this phone.',
  'no-answer':
    'The connection was lost after the book went out. Look at the Picco before you send it again.',
  refused: 'The Picco did not take the file. It may be full.',
  hidden:
    'A Picco answers, but its address did not come through. Search again, or type the address below.',
  address: 'Type an address on your Wi-Fi, like 192.168.1.20.',
  file: 'Hive could not send this file.',
  canceled: 'Stopped.',
  unsupported: 'Sending over Wi-Fi works only on Android for now.',
} satisfies Record<ReaderErrorKind, string>;

export function booksErrorText(error: unknown): string {
  if (error instanceof ReaderConnectionError) return readerText[error.kind];
  if (error instanceof BooxError) return booxProblemText[error.problem];
  if (error instanceof BookError) return problemText[error.problem];
  if (error instanceof TooLargeError) return problemText['too-large'];
  return 'Something went wrong. Try again.';
}

export const isCanceled = (error: unknown): boolean =>
  (error instanceof ReaderConnectionError && error.kind === 'canceled') ||
  (error instanceof Error && error.name === 'AbortError');
