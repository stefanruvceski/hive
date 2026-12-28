// Photos another app shares to Hive (Share → Hive in the phone's photo app, Android only). They come
// beside the link that opens Hive, so they wait here, in memory only, and the route carries an id.
import { clearSharedPayloads, getSharedPayloads } from 'expo-sharing';

import { newId } from '@/utils/ids';

/** What expo-sharing opens Hive with: `hive://expo-sharing`. */
const SHARE_LINK = /^[a-z][a-z\d+.-]*:\/\/expo-sharing(?:[/?#]|$)/i;

let last: { id: string; uris: string[] } | null = null;

/** Takes over what was shared, and gives it an id; null when there is no photo in it. */
export function receiveShared(): string | null {
  try {
    // `content://` only: what the other app has and lets Hive read. A path could be Hive's own file.
    const uris = getSharedPayloads()
      .filter(({ shareType, value }) => shareType === 'image' && value.startsWith('content://'))
      .map(({ value }) => value);
    clearSharedPayloads();
    if (uris.length === 0) return null;
    last = { id: newId(), uris };
    return last.id;
  } catch {
    // Nothing is lost: the photos are still in the app that shared them.
    return null;
  }
}

/**
 * Where a link that opens Hive leads: shared photos to a sheet of their own, so an unfinished one
 * stays open under it; any other link where it says. Null stays on the screen in front. Runs before
 * any screen and must not throw (`src/app/+native-intent.ts`).
 */
export function routeOfShare({ path, initial }: { path: string; initial: boolean }): string | null {
  const isShare = SHARE_LINK.test(path);
  // Asked at every start: when Android closed Hive in the background, a share starts it again
  // without the link.
  const id = isShare || initial ? receiveShared() : null;
  if (id) return `/prints/shared/${id}`;
  if (!isShare) return path;
  return initial ? '/' : null;
}

/** The photos of a share; null when another came after it, or Hive was started again since. */
export const sharedPhotos = (id: string): readonly string[] | null =>
  last?.id === id ? last.uris : null;
