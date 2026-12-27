import { useQueryClient } from '@tanstack/react-query';

import { sessionQuery, useSaveSession } from '../data/session-queries';
import type { Session } from '../domain/types';

/**
 * Changes a workout as it is at the moment of the tap, not as it was drawn: while the figure keeps
 * the phone busy two quick taps can come before the screen is drawn again, and the second one would
 * otherwise be built on the old workout and undo the first.
 */
export function useEditSession(id: string) {
  const queryClient = useQueryClient();
  const save = useSaveSession();
  const { queryKey } = sessionQuery(id);

  /** The workout after the change; null when there is none. */
  const edit = (change: (session: Session) => Session): Session | null => {
    const session = queryClient.getQueryData(queryKey);
    if (!session) return null;
    const next = change(session);
    queryClient.setQueryData(queryKey, next);
    save.mutate(next);
    return next;
  };
  return { edit, isError: save.isError };
}
