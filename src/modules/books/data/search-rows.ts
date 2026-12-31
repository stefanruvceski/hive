import { getDb } from '@/lib/db/client';
import { searchableText, type SearchRow } from '@/utils/app-search';

import { booksItems } from './schema';
import { formatNames, isFormat } from '../domain/formats';

/** Every book and picture on the shelf, for the search across apps. */
export function booksSearchRows(): SearchRow[] {
  return getDb()
    .select()
    .from(booksItems)
    .all()
    .map(({ id, title, author, format, addedAt }) => ({
      id,
      title,
      detail: author || (isFormat(format) ? formatNames[format] : ''),
      date: addedAt.slice(0, 10),
      href: { pathname: '/books/item/[id]', params: { id } },
      text: searchableText([title, author]),
    }));
}
