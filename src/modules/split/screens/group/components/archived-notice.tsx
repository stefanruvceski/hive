import { ThemedText } from '@/components/themed-text';
import { Group } from '@/components/ui/form-fields';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';

import { useArchiveGroup } from '../../../data/queries';

/** Why an archived group takes no new expenses, and the way back. */
export function ArchivedNotice({ groupId }: { groupId: string }) {
  const archive = useArchiveGroup();
  return (
    <Group title="Archived">
      <ThemedText themeColor="textSecondary" testID="split-group-archived">
        It takes no new expenses and is left out of your totals.
      </ThemedText>
      <TextButton
        label="Unarchive group"
        align="start"
        onPress={() =>
          archive.mutate(
            { id: groupId, archived: false },
            {
              onError: () =>
                showSnackbar({ message: 'Could not unarchive. Try again.', tone: 'error' }),
            },
          )
        }
        testID="split-group-unarchive"
      />
    </Group>
  );
}
