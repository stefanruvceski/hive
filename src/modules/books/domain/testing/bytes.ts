// Jest only: files made in the test, and a way to read them the way a phone does.
import { strToU8, zipSync } from 'fflate';

import type { ByteSource } from '../zip';

/** `log` gets every read, so a test can see how much was asked for. */
export const sourceOf = (bytes: Uint8Array, log: number[] = []): ByteSource => ({
  size: bytes.length,
  read: async (offset, length) => {
    log.push(length);
    return bytes.subarray(offset, offset + length);
  },
});

export const zipOf = (files: Record<string, string | Uint8Array>): Uint8Array =>
  zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, content]) => [
        name,
        typeof content === 'string' ? strToU8(content) : content,
      ]),
    ),
  );

export const fromBase64 = (text: string): Uint8Array =>
  Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

export const joined = (pieces: readonly Uint8Array[]): Uint8Array => {
  const all = new Uint8Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
  let at = 0;
  for (const piece of pieces) {
    all.set(piece, at);
    at += piece.length;
  }
  return all;
};

/** The smallest EPUB with the given description. */
export const epubOf = (opf: string, more: Record<string, string | Uint8Array> = {}): Uint8Array =>
  zipOf({
    mimetype: 'application/epub+zip',
    'META-INF/container.xml':
      '<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>',
    'OPS/book.opf': `<package>${opf}</package>`,
    ...more,
  });
