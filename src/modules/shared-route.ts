// Where a link from outside leads. Lives here, next to registry.ts, because two apps take what other
// apps share: Books takes files, Prints takes pictures.
import { receiveSharedBooks } from './books/data/shared-files';
import { routeOfShare } from './prints/data/shared-photos';

/** Runs before any screen and must not throw (`src/app/+native-intent.ts`). */
export function routeOfLink(link: { path: string; initial: boolean }): string | null {
  // First: Prints takes the pictures of a share and forgets the rest.
  const books = receiveSharedBooks();
  return books ? `/books/shared/${books}` : routeOfShare(link);
}
