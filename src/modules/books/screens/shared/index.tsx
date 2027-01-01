import { router } from 'expo-router';
import { useEffect, useRef } from 'react';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { isMadeBook } from '@/utils/made-book';

import { type Added, useAddShared } from '../../data/shelf-queries';
import { addedText } from '../../domain/added-text';
import { booksErrorText } from '../../domain/errors';

/** A book Hive just made is not "nothing new", also when the same one was there. */
function resultTitle({ added, already }: Added, isMade: boolean): string {
  if (added.length > 0 || (isMade && already.length > 0)) return 'On your shelf';
  return isMade ? 'Could not add it' : 'Nothing new';
}

/** Books another app shared, or one Hive made: put on the shelf at once, and here is what became of them. */
export function BooksShared({ share }: { share: string }) {
  const { mutate, data, isError, error } = useAddShared();
  const started = useRef<string | null>(null);
  useEffect(() => {
    // Once for each share, also when the screen is drawn again.
    if (started.current === share) return;
    started.current = share;
    mutate(share);
  }, [share, mutate]);

  const item = data?.added[0]?.id ?? data?.already[0];
  const isMade = isMadeBook(share);
  const [text, description] = isError
    ? ['Could not add it', booksErrorText(error)]
    : data === null
      ? isMade
        ? ['This book is no longer here', 'Make it again.']
        : ['This share is no longer here', 'Share the book to Hive again.']
      : data
        ? [resultTitle(data, isMade), addedText(data)]
        : ['', ''];
  return (
    <ModuleScreen
      id="books-shared"
      title={isMade ? 'Your new book' : 'Shared with Hive'}
      scrolls={false}>
      {text ? (
        <EmptyState
          title={text}
          description={description}
          action={
            <PrimaryButton
              label={item ? (isMade ? 'Send to the Picco' : 'Open it') : 'Open your shelf'}
              onPress={() =>
                item
                  ? router.replace({
                      pathname: isMade ? '/books/send/[id]' : '/books/item/[id]',
                      params: { id: item },
                    })
                  : router.replace('/books')
              }
              testID="books-shared-open"
            />
          }
          testID="books-shared-result"
        />
      ) : (
        <>
          <LoadingState testID="books-shared-loading" />
          <ThemedText type="footnote" aria-live="polite" style={{ textAlign: 'center' }}>
            Putting it on your shelf…
          </ThemedText>
        </>
      )}
    </ModuleScreen>
  );
}
