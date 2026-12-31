import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';

import { type Find, useTake } from '../data/store-queries';
import { booksErrorText } from '../domain/errors';

type Props = {
  find: () => Find | Promise<Find>;
  title: string;
  testID: string;
};

/** Downloads one book and puts it on the shelf; each row has its own, so several can go at once. */
export function TakeButton({ find, title, testID }: Props) {
  const take = useTake();
  const run = async () => {
    try {
      take.mutate(await find(), {
        onSuccess: ({ isNew }) =>
          showSnackbar({
            message: isNew ? `${title} is on your shelf.` : `${title} was on your shelf already.`,
          }),
        onError: (error) => showSnackbar({ message: booksErrorText(error), tone: 'error' }),
      });
    } catch (error) {
      showSnackbar({ message: booksErrorText(error), tone: 'error' });
    }
  };
  const label = take.isPending ? 'Adding…' : take.isSuccess ? 'Added' : 'Add';
  return (
    <TextButton
      label={label}
      disabled={take.isPending || take.isSuccess}
      onPress={() => void run()}
      testID={testID}
    />
  );
}
