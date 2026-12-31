import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { Group, LinkRow } from '@/components/ui/form-fields';
import { TextButton } from '@/components/ui/text-button';

import type { ListSync } from './use-list-sync';
import { type ListKind, useUnsent } from '../data/list-queries';
import { booksErrorText } from '../domain/errors';

/** Whether the Picco will see the list as it is here, and what to do when not. */
export function SyncLine({ kind, sync }: { kind: ListKind; sync: ListSync }) {
  const unsent = useUnsent(kind).data ?? false;
  const { isConnected, isSyncing, error, now } = sync;
  if (!isConnected) {
    return (
      <Group>
        <ThemedText type="footnote">
          The Picco gets this list from your BOOX account. Until it is connected, the list is only
          here.
        </ThemedText>
        <LinkRow
          title="Connect your BOOX account"
          onPress={() => router.push('/books/account')}
          testID={`books-${kind}-connect`}
        />
      </Group>
    );
  }
  const text = isSyncing
    ? 'Checking with BOOX…'
    : error
      ? booksErrorText(error)
      : unsent
        ? 'Not at BOOX yet.'
        : 'In step with BOOX. The Picco shows it after its next refresh.';
  return (
    <Group>
      <ThemedText type="footnote" aria-live="polite" testID={`books-${kind}-sync-text`}>
        {text}
      </ThemedText>
      <TextButton
        label="Sync now"
        align="start"
        disabled={isSyncing}
        onPress={now}
        testID={`books-${kind}-sync`}
      />
    </Group>
  );
}
