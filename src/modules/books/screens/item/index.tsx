import { router } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Group, LinkRow } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { formatBytes } from '@/utils/bytes';
import { goBack } from '@/utils/navigation';

import { Cover } from '../../components/cover';
import { Gone } from '../../components/gone';
import { useLastSeen } from '../../components/use-last-seen';
import { readingStates } from '../../data/schema';
import { useFollowCloud, useIsSending } from '../../data/send-queries';
import {
  type BookItem,
  type BookSend,
  useBookItem,
  useDeleteItem,
  useSends,
  useSetState,
  useShareItem,
} from '../../data/shelf-queries';
import { formatNames, isFormat } from '../../domain/formats';
import { sendText, stateNames } from '../../domain/shelf';

const states = readingStates.map((value) => ({ value, label: stateNames[value] }));

/** One book or picture: how far the reader is with it, and sending it to the Picco. */
export function BooksItem({ id }: { id: string }) {
  const query = useBookItem(id);
  const item = useLastSeen(query.data);
  return item ? <ItemBody item={item} /> : <Gone id="books-item" title="Book" query={query} />;
}

function ItemBody({ item }: { item: BookItem }) {
  const formatDate = useFormatDate();
  const setState = useSetState();
  const isSending = useIsSending();
  const { id, title, author, kind, format, size, hasFile, coverUri, addedAt } = item;
  const name = isFormat(format) ? formatNames[format] : format;
  return (
    <ModuleScreen id="books-item" title={kind === 'book' ? 'Book' : 'Picture'}>
      <View style={styles.top}>
        <Cover uri={coverUri} id={id} kind={kind} size="large" />
        <ThemedText type="headline" role="heading" style={styles.center} testID="books-item-name">
          {title}
        </ThemedText>
        {author ? (
          <ThemedText themeColor="textSecondary" style={styles.center}>
            {author}
          </ThemedText>
        ) : null}
        <ThemedText type="footnote" style={styles.center}>
          {`${name} · ${formatBytes(size)} · added ${formatDate(addedAt.slice(0, 10))}`}
        </ThemedText>
      </View>
      {kind === 'book' ? (
        <SegmentedControl
          options={states}
          value={item.state}
          onChange={(state) =>
            setState.mutate(
              { id, state },
              {
                onError: () =>
                  showSnackbar({ message: 'Could not save that. Try again.', tone: 'error' }),
              },
            )
          }
          label="How far you are"
          testID="books-item-state"
        />
      ) : null}
      {hasFile ? (
        <PrimaryButton
          label={isSending ? 'Sending…' : 'Send to the Picco'}
          disabled={isSending}
          onPress={() => router.push({ pathname: '/books/send/[id]', params: { id } })}
          testID="books-item-send"
        />
      ) : (
        <ThemedText type="body" themeColor="textSecondary" testID="books-item-no-file">
          The file is not on this phone: a backup does not hold files. Add it again to send it.
        </ThemedText>
      )}
      <Sends itemId={id} />
      <Actions item={item} />
    </ModuleScreen>
  );
}

/** How the last sends went. While one waits in the cloud, BOOX is asked now and then. */
function Sends({ itemId }: { itemId: string }) {
  const sends = useSends(itemId);
  const formatDate = useFormatDate();
  useFollowCloud(itemId, sends.data?.some(({ result }) => result === 'waiting') ?? false);
  if (!sends.data?.length) return null;
  return (
    <Group title="Sent">
      {sends.data.map((send: BookSend) => (
        <View key={send.id} style={styles.send} testID={`books-send-${send.id}`}>
          <ThemedText aria-live="polite">{sendText(send)}</ThemedText>
          <ThemedText type="footnote">{formatDate(localTime(send.at))}</ThemedText>
        </View>
      ))}
    </Group>
  );
}

/** An instant as the phone's own clock had it, in the form `useFormatDate` reads. */
function localTime(at: string): string {
  const date = new Date(at);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function Actions({ item }: { item: BookItem }) {
  const remove = useDeleteItem();
  const share = useShareItem();
  const guard = useSubmitGuard();
  const { id, title, hasFile } = item;
  const failed = (message: string) => () => showSnackbar({ message, tone: 'error' });
  const confirm = () =>
    Alert.alert(`Delete ${title}?`, 'It is deleted from this phone. What is on the Picco stays.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          guard((release) =>
            remove.mutate(id, {
              onSuccess: () => goBack(),
              onError: () => {
                release();
                failed('Could not delete it. Try again.')();
              },
            }),
          ),
      },
    ]);
  return (
    <Group>
      <LinkRow
        title="Title and author"
        onPress={() => router.push({ pathname: '/books/details/[id]', params: { id } })}
        testID="books-item-details"
      />
      {hasFile && item.kind === 'book' ? (
        <LinkRow
          title="Cover on the lock screen"
          onPress={() => router.push({ pathname: '/books/jacket/[id]', params: { id } })}
          testID="books-item-jacket"
        />
      ) : null}
      {hasFile ? (
        <LinkRow
          title="Share the file"
          onPress={() => share.mutate(item, { onError: failed('Could not share it. Try again.') })}
          testID="books-item-share"
        />
      ) : null}
      <TextButton
        label="Delete"
        align="start"
        destructive
        disabled={remove.isPending}
        onPress={confirm}
        testID="books-item-delete"
      />
    </Group>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', gap: Spacing.two },
  center: { textAlign: 'center' },
  send: { paddingVertical: Spacing.two, gap: Spacing.half },
});
