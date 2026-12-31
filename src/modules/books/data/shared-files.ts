// Books another app shares to Hive (Share → Hive in a browser or in Files, Android only). They wait
// here, in memory, and the route carries an id, like Prints' photos (docs/decisions/0012, 0015).
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing';

import { newId } from '@/utils/ids';

let last: { id: string; uris: string[] } | null = null;

/**
 * Takes over a share with a book in it, and gives it an id; null for any other. Pictures alone are for
 * Prints, which asks next; pictures that come with a book go on the shelf with it.
 */
export function receiveSharedBooks(): string | null {
  try {
    // `content://` only: what the other app has and lets Hive read. A path could be Hive's own file.
    const shared = getSharedPayloads().filter(
      ({ shareType, value }) =>
        /^(?:file|image)$/.test(shareType) && value.startsWith('content://'),
    );
    if (!shared.some(({ shareType }) => shareType === 'file')) return null;
    clearSharedPayloads();
    last = { id: newId(), uris: shared.map(({ value }) => value) };
    return last.id;
  } catch {
    // Nothing is lost: the files are still in the app that shared them.
    return null;
  }
}

/** The files of a share; null when another came after it, or Hive was started again since. */
export const sharedFiles = (id: string): readonly string[] | null =>
  last?.id === id ? last.uris : null;
