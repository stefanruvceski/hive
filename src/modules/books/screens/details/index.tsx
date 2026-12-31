import { useState } from 'react';

import { Field, Group } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { SaveButton } from '@/components/ui/save-button';
import { useConfirmDiscard } from '@/hooks/use-confirm-discard';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { goBack } from '@/utils/navigation';

import { Gone } from '../../components/gone';
import { useLastSeen } from '../../components/use-last-seen';
import { type BookItem, useBookItem, useSaveDetails } from '../../data/shelf-queries';

const TITLE = 'Title and author';

/** What a book is called, here and on the reader. */
export function BooksDetails({ id }: { id: string }) {
  const query = useBookItem(id);
  const item = useLastSeen(query.data);
  return item ? <Form item={item} /> : <Gone id="books-details" title={TITLE} query={query} />;
}

function Form({ item }: { item: BookItem }) {
  const save = useSaveDetails();
  const guard = useSubmitGuard();
  const [title, setTitle] = useState(item.title);
  const [author, setAuthor] = useState(item.author);
  const [error, setError] = useState<string | null>(null);
  const leave = useConfirmDiscard({ title, author });
  const submit = () => {
    if (!title.trim()) return setError('Enter a title.');
    setError(null);
    guard((release) =>
      save.mutate(
        { id: item.id, title, author },
        {
          onSuccess: () => leave(goBack),
          onError: () => {
            release();
            setError('Could not save it. Try again.');
          },
        },
      ),
    );
  };
  return (
    <ModuleScreen
      id="books-details"
      title={TITLE}
      error={error}
      trailing={
        <SaveButton onPress={submit} disabled={save.isPending} testID="books-details-save" />
      }>
      <Group>
        <Field
          label="Title"
          value={title}
          onChangeText={setTitle}
          maxLength={300}
          testID="books-details-title-field"
        />
        <Field
          label="Author"
          value={author}
          onChangeText={setAuthor}
          onSubmitEditing={submit}
          returnKeyType="done"
          testID="books-details-author"
        />
      </Group>
    </ModuleScreen>
  );
}
