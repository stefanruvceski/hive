/** Why a file can't be a book or a picture on the shelf, or can't be made ready for the reader. */
export type BookProblem =
  'unknown' | 'protected' | 'damaged' | 'too-large' | 'empty' | 'packing' | 'unread' | 'no-camera';

export class BookError extends Error {
  constructor(public readonly problem: BookProblem) {
    super(`Book: ${problem}`);
    this.name = 'BookError';
  }
}

export const problemText = {
  unknown: 'Hive doesn’t know this kind of file.',
  protected: 'This book has copy protection (DRM), so only the shop’s own app can open it.',
  damaged: 'This file is damaged or incomplete. Try to download it again.',
  'too-large': 'This file is too large.',
  empty: 'There is nothing to read in this file.',
  packing: 'This Kindle book is packed in a way Hive can’t read yet.',
  unread: 'Hive could not open this file. Try again.',
  'no-camera': 'Hive may not use the camera. Allow it in the phone’s settings, or pick a photo.',
} satisfies Record<BookProblem, string>;
