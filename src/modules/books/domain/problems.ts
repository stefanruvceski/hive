/** Why a file can't be a book or a picture on the shelf, or can't be made ready for the reader. */
export type BookProblem = 'unknown' | 'protected' | 'damaged' | 'too-large' | 'empty' | 'packing';

export class BookError extends Error {
  constructor(public readonly problem: BookProblem) {
    super(`Book: ${problem}`);
    this.name = 'BookError';
  }
}

/** The user pressed Cancel. A phone's `AbortSignal` carries no reason of its own. */
export class StoppedError extends Error {
  constructor() {
    super('Stopped');
    this.name = 'AbortError';
  }
}

export const problemText = {
  unknown: 'Hive doesn’t know this kind of file.',
  protected: 'This book has copy protection (DRM), so only the shop’s own app can open it.',
  damaged: 'This file is damaged or incomplete. Try to download it again.',
  'too-large': 'This file is too large.',
  empty: 'There is nothing to read in this file.',
  packing: 'This Kindle book is packed in a way Hive can’t read yet.',
} satisfies Record<BookProblem, string>;
