import { router } from 'expo-router';

import { showSnackbar } from '@/components/ui/snackbar';

import { useAddFiles } from '../../data/shelf-queries';
import { addedText } from '../../domain/added-text';
import { booksErrorText } from '../../domain/errors';

/** Lets the user pick files, and says what became of them. */
export function useAddBooks(): { add: () => void; isAdding: boolean } {
  const { mutate, isPending } = useAddFiles();
  const add = () =>
    mutate(undefined, {
      onSuccess: (result) => {
        if (!result) return;
        const [only] = result.added;
        const alone = only && result.added.length === 1;
        showSnackbar({
          message: addedText(result),
          tone: result.added.length === 0 && result.refused.length > 0 ? 'error' : 'info',
          ...(alone
            ? {
                actionLabel: 'Open',
                onAction: () =>
                  router.push({ pathname: '/books/item/[id]', params: { id: only.id } }),
              }
            : {}),
        });
      },
      onError: (error) => showSnackbar({ message: booksErrorText(error), tone: 'error' }),
    });
  return { add, isAdding: isPending };
}
