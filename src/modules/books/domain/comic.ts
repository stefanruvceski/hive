// The pages of a comic, in the order they are read. Pure; tested in comic.test.ts.
import { isPictureName } from './formats';
import type { ZipEntry } from './zip';

const order = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

/** Page 10 comes after page 9, not after page 1. */
export const comicPages = (entries: readonly ZipEntry[]): ZipEntry[] =>
  entries.filter(({ name }) => isPictureName(name)).sort((a, b) => order.compare(a.name, b.name));
