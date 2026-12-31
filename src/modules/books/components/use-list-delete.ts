import { showSnackbar } from '@/components/ui/snackbar';

import type { ListSync } from './use-list-sync';
import { type ListKind, useDeleteFromList, useRestoreToList } from '../data/list-queries';

/** Deletes one line, with Undo while BOOX has not heard of it. */
export function useListDelete(kind: ListKind, sync: ListSync): (id: string) => void {
  const remove = useDeleteFromList(kind);
  const restore = useRestoreToList(kind);
  const failed = () => showSnackbar({ message: 'Could not do that. Try again.', tone: 'error' });
  return (id) =>
    remove.mutate(id, {
      onSuccess: () => {
        sync.soon();
        showSnackbar({
          message: 'Deleted',
          actionLabel: 'Undo',
          onAction: () => restore.mutate(id, { onSuccess: sync.soon, onError: failed }),
        });
      },
      onError: failed,
    });
}
