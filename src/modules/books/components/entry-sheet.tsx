import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { DateField } from '@/components/ui/date-field';
import { Field } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { useSubmitGuard } from '@/hooks/use-submit-guard';

import { LONGEST_TITLE } from '../domain/lists-sync';

export type Entry = {
  /** Null for a new one. */
  id: string | null;
  title: string;
  /** Only a countdown has a day. */
  date?: string;
};

type Props = {
  /** Prefix of the test ids. */
  id: string;
  heading: string;
  entry: Entry | null;
  onSave: (entry: Entry, done: (error?: Error) => void) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
};

/** Adds or changes one line of a list on the reader. */
export function EntrySheet({ id, heading, entry, onSave, onDelete, onClose }: Props) {
  return (
    <BottomSheet visible={entry !== null} onClose={onClose} id={id}>
      {entry ? (
        <Form
          key={entry.id ?? 'new'}
          id={id}
          heading={heading}
          entry={entry}
          onSave={onSave}
          onDelete={onDelete}
          onClose={onClose}
        />
      ) : null}
    </BottomSheet>
  );
}

function Form({ id, heading, entry, onSave, onDelete, onClose }: Props & { entry: Entry }) {
  const guard = useSubmitGuard();
  const [title, setTitle] = useState(entry.title);
  const [date, setDate] = useState(entry.date);
  const [error, setError] = useState<string | undefined>();
  const save = () => {
    if (!title.trim()) return setError('Enter a text.');
    guard((release) =>
      onSave({ id: entry.id, title, date }, (problem) => {
        if (!problem) return onClose();
        release();
        setError('Could not save it. Try again.');
      }),
    );
  };
  return (
    <>
      <ThemedText type="section" role="heading">
        {heading}
      </ThemedText>
      <Field
        label="Text"
        value={title}
        onChangeText={setTitle}
        onSubmitEditing={save}
        returnKeyType="done"
        // The reader has one line for it.
        maxLength={LONGEST_TITLE}
        autoFocus={entry.id === null}
        error={error}
        testID={`${id}-text`}
      />
      {date === undefined ? null : (
        <DateField value={date} onChange={setDate} label="Day" testID={`${id}-date`} />
      )}
      <PrimaryButton label="Save" onPress={save} testID={`${id}-save`} />
      {entry.id ? (
        <TextButton
          label="Delete"
          destructive
          onPress={() => {
            onDelete(entry.id ?? '');
            onClose();
          }}
          testID={`${id}-delete`}
        />
      ) : null}
    </>
  );
}
