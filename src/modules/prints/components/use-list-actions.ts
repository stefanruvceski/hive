import { showSnackbar } from '@/components/ui/snackbar';
import { countLabel } from '@/utils/plural';

import { useArchivePrints, useDeletePrints, useUndeletePrints } from '../data/queries';

const failed = () =>
  showSnackbar({ message: 'That was not saved. Please try again.', tone: 'error' });

const said = (count: number, done: string) =>
  `${count === 1 ? 'Print' : countLabel(count, 'print')} ${done}`;

/**
 * Putting prints away, back, or deleting them, each with Undo. `then` runs once it is saved, for a
 * screen that closes after it.
 */
export function useListActions() {
  const archive = useArchivePrints();
  const remove = useDeletePrints();
  const undelete = useUndeletePrints();

  const move = (ids: string[], archived: boolean, then?: () => void) =>
    archive.mutate(
      { ids, archived },
      {
        onSuccess: () => {
          showSnackbar({
            message: said(ids.length, archived ? 'archived' : 'back in the list'),
            actionLabel: 'Undo',
            onAction: () => archive.mutate({ ids, archived: !archived }, { onError: failed }),
          });
          then?.();
        },
        onError: failed,
      },
    );

  return {
    archive: (ids: string[], then?: () => void) => move(ids, true, then),
    putBack: (ids: string[], then?: () => void) => move(ids, false, then),
    remove: (ids: string[], then?: () => void) =>
      remove.mutate(ids, {
        onSuccess: (deleted) => {
          showSnackbar({
            message: said(deleted.length, 'deleted'),
            actionLabel: 'Undo',
            onAction: () => undelete.mutate(deleted, { onError: failed }),
          });
          then?.();
        },
        onError: failed,
      }),
  };
}
