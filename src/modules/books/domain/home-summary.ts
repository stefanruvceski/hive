// What Books says on Home today. Pure; tested in home-summary.test.ts.
import type { HomeSummary } from '@/utils/home-summary';

export type HomeShelf = {
  /** What is being read, the last one opened for reading first. */
  reading: { title: string; author: string } | null;
  toRead: number;
};

export function booksHomeSummary({ reading, toRead }: HomeShelf): HomeSummary {
  if (reading) {
    const { title, author } = reading;
    return {
      kind: 'message',
      caption: 'Reading',
      headline: title,
      body: author,
      label: `Reading ${title}${author ? ` by ${author}` : ''}`,
    };
  }
  if (toRead === 0) {
    const headline = 'Nothing to read';
    return { kind: 'message', headline, body: 'Put a book on your shelf', label: headline };
  }
  const books = toRead === 1 ? 'book' : 'books';
  return {
    kind: 'message',
    headline: String(toRead),
    figure: true,
    footnote: books,
    body: 'waiting on your shelf',
    label: `${toRead} ${books} waiting on your shelf`,
  };
}
