// "82.4 kg" typed into Search. Pure. Tested in typed-weight.test.ts.
import { normalizeSearch } from '@/utils/search-text';

import { readKg } from './numbers';

/** A body weight: a number with "kg", or after "weight" (also in Serbian); null for anything else. */
export function readTypedWeight(text: string): number | null {
  const found =
    /^(\d{2,3}(?:[.,]\d{1,2})?) ?kg$/.exec(text.trim().toLowerCase()) ??
    /^(?:weight|kilaza|tezina) (\d{2,3}(?:[.,]\d{1,2})?)(?: ?kg)?$/.exec(normalizeSearch(text));
  return found?.[1] ? readKg(found[1]) : null;
}
