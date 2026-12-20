// Rolling back an optimistic update (docs/agent-rules/07 §2) without making things worse.
import type { QueryClient, QueryKey } from '@tanstack/react-query';

/**
 * Puts `previous` back after a failed optimistic write, but only when it is safe:
 * - no snapshot (the cache was empty when the write began): nothing to restore, and writing
 *   `undefined` would wipe the cache; the refetch after the write settles fills it again;
 * - another write of the same kind still running: the snapshot predates it, so restoring it would
 *   undo that write's optimistic change too; the refetch after the last one settles is right.
 * The failing write itself still counts as running while its onError runs.
 */
export function rollback<T>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  mutationKey: QueryKey,
  previous: T | undefined,
): void {
  if (previous === undefined) return;
  if (queryClient.isMutating({ mutationKey }) > 1) return;
  queryClient.setQueryData(queryKey, previous);
}
