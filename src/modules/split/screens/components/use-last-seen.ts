import { useState } from 'react';

/**
 * The row a form is editing, kept after it is deleted: the list refreshes before the screen has
 * slid away, and the form must not turn blank or say "gone" under the user's finger. A row that
 * was never there stays undefined.
 */
export function useLastSeen<T extends { id: string }>(
  id: string | undefined,
  row: T | undefined,
): T | undefined {
  const [seen, setSeen] = useState(row);
  if (row && row !== seen) setSeen(row);
  return row ?? (seen?.id === id ? seen : undefined);
}
