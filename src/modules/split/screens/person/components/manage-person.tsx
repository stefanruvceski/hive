import { useState } from 'react';
import { Alert } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Chips, Group } from '@/components/ui/form-fields';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { goBack } from '@/utils/navigation';

import {
  type Person,
  type SplitState,
  useDeletePerson,
  useMergePeople,
} from '../../../data/queries';
import { saveErrorText } from '../../../domain/errors';
import { mergeOptions } from '../../../domain/people';

/** Tidying up the people list: one person entered twice, or someone who is in nothing any more. */
export function ManagePerson({
  data,
  person,
  inGroups,
  guard,
  onError,
}: {
  data: SplitState;
  person: Person;
  inGroups: boolean;
  /** The screen's own: a rename, a merge and a delete must not run into each other. */
  guard: (submit: (release: () => void) => void) => void;
  onError: (message: string | null) => void;
}) {
  const merge = useMergePeople();
  const remove = useDeletePerson();
  const [merging, setMerging] = useState(false);
  const others = mergeOptions(person.id, data.people, data.groups, data);

  const done = (message: string, release: () => void) => ({
    onSuccess: () => {
      goBack();
      showSnackbar({ message });
    },
    onError: (e: Error) => {
      release();
      onError(saveErrorText(e));
    },
  });

  const confirmMerge = (intoId: string) => {
    const into = others.find((p) => p.id === intoId);
    if (!into) return;
    Alert.alert(
      `Merge ${person.name} into ${into.name}?`,
      `${person.name}’s groups, expenses and payments become ${into.name}’s. No balance changes. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Merge',
          onPress: () => {
            onError(null);
            guard((release) =>
              merge.mutate(
                { fromId: person.id, intoId },
                done(`Merged into ${into.name}`, release),
              ),
            );
          },
        },
      ],
    );
  };

  const confirmDelete = () =>
    Alert.alert(`Delete ${person.name}?`, 'They are in no group and have no expenses.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          onError(null);
          guard((release) => remove.mutate(person.id, done(`Deleted ${person.name}`, release)));
        },
      },
    ]);

  return (
    <Group title="Manage">
      {others.length > 0 && !merging ? (
        <TextButton
          label="Same person as someone else"
          align="start"
          onPress={() => setMerging(true)}
          testID="split-person-merge"
        />
      ) : null}
      {others.length > 0 && merging ? (
        <>
          <ThemedText type="footnote" themeColor="textTertiary">
            {`Who is ${person.name} the same person as? Only people who share no group are listed.`}
          </ThemedText>
          <Chips
            label="Merge into"
            options={others.map((p) => ({ value: p.id, label: p.name }))}
            value={null}
            onChange={confirmMerge}
            idPrefix="split-person-merge"
          />
        </>
      ) : null}
      {inGroups ? (
        <ThemedText type="footnote" themeColor="textTertiary" testID="split-person-in-groups">
          {`${person.name} can be deleted once they are in no group.`}
        </ThemedText>
      ) : (
        <TextButton
          label="Delete person"
          destructive
          align="start"
          onPress={confirmDelete}
          testID="split-person-delete"
        />
      )}
    </Group>
  );
}
