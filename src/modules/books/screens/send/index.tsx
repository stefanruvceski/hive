import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Field, Group, LinkRow } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';
import { canReachReaders, ReaderConnectionError } from '@/lib/local-reader';

import { type SendState, useSend } from './use-send';
import { BookRow } from '../../components/book-row';
import { Gone } from '../../components/gone';
import { useLastSeen } from '../../components/use-last-seen';
import { useBooxAccount } from '../../data/account-queries';
import { useIsSending, useLastReader, useReaders } from '../../data/send-queries';
import { type BookItem, useBookItem } from '../../data/shelf-queries';
import { parseAddress } from '../../domain/address';
import { booksErrorText } from '../../domain/errors';

const TITLE = 'Send to the Picco';

/** Sends one book or picture: to a reader on this Wi-Fi, or through BOOX's cloud. */
export function BooksSend({ id }: { id: string }) {
  const query = useBookItem(id);
  const item = useLastSeen(query.data);
  return item ? <SendBody item={item} /> : <Gone id="books-send" title={TITLE} query={query} />;
}

function SendBody({ item }: { item: BookItem }) {
  const send = useSend(item);
  // Also one that was started before this screen was left and opened again.
  const isBusy = useIsSending() || send.state.status === 'sending';
  return (
    <ModuleScreen
      id="books-send"
      title={TITLE}
      error={send.state.status === 'failed' ? send.state.text : null}>
      <BookRow
        id={item.id}
        title={item.title}
        lines={[item.author]}
        cover={item.coverUri}
        kind={item.kind}
        testID="books-send-item"
      />
      {isBusy ? (
        <Going state={send.state} onCancel={send.cancel} />
      ) : (
        <>
          <OverWifi
            isEpub={item.kind === 'book' && item.format !== 'opub'}
            onSend={send.overWifi}
          />
          <ThroughCloud onSend={send.throughCloud} />
        </>
      )}
    </ModuleScreen>
  );
}

function Going({ state, onCancel }: { state: SendState; onCancel: () => void }) {
  const mine = state.status === 'sending';
  const sent = mine ? state.sent : null;
  const text =
    sent === null
      ? mine
        ? 'Getting it ready…'
        : 'Another book is on its way. Wait for it to finish.'
      : sent >= 1
        ? 'Almost done: the Picco is saving it…'
        : `Sending… ${Math.round(sent * 100)} %`;
  return (
    <View style={styles.going}>
      <ThemedText type="headline" aria-live="polite" testID="books-send-progress">
        {text}
      </ThemedText>
      {mine ? <TextButton label="Cancel" onPress={onCancel} testID="books-send-cancel" /> : null}
    </View>
  );
}

type WifiProps = {
  /** What goes out is an EPUB, which only newer software on the reader opens. */
  isEpub: boolean;
  onSend: (host: string) => void;
};

function OverWifi({ isEpub, onSend }: WifiProps) {
  const readers = useReaders();
  const last = useLastReader().data;
  const isListed = readers.data?.some(({ host }) => host === last);
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | undefined>();
  if (!canReachReaders()) {
    return (
      <ThemedText type="body" themeColor="textSecondary" testID="books-send-unsupported">
        Sending over Wi-Fi works only on Android for now.
      </ThemedText>
    );
  }
  const sendTyped = () => {
    const host = parseAddress(address);
    setError(host ? undefined : 'Type an address on your Wi-Fi, like 192.168.1.20.');
    if (host) onSend(host);
  };
  return (
    <>
      <Group title="On this Wi-Fi">
        {readers.data?.map(({ name, host }) => (
          <LinkRow
            key={host}
            title={name}
            value="Send"
            onPress={() => onSend(host)}
            testID={`books-reader-${host}`}
          />
        ))}
        {last && !isListed ? (
          <LinkRow
            title="Picco from last time"
            value={last}
            onPress={() => onSend(last)}
            testID="books-reader-last"
          />
        ) : null}
        <ThemedText type="footnote" aria-live="polite" testID="books-send-search">
          {searchText(readers)}
        </ThemedText>
        <TextButton
          label="Search again"
          align="start"
          disabled={readers.isFetching}
          onPress={() => void readers.refetch()}
          testID="books-send-again"
        />
        {isEpub ? (
          <ThemedText type="footnote" testID="books-send-epub-hint">
            If the Picco says “Open Failed”, update its software: older versions can’t read EPUB.
            Until then, send the book through the cloud.
          </ThemedText>
        ) : null}
      </Group>
      <Group title="By address">
        <Field
          label="Address"
          value={address}
          onChangeText={setAddress}
          onSubmitEditing={sendTyped}
          placeholder="192.168.1.20"
          keyboardType="numbers-and-punctuation"
          autoCapitalize="none"
          autoCorrect={false}
          error={error}
          testID="books-send-address"
        />
        <TextButton
          label="Send to this address"
          align="start"
          onPress={sendTyped}
          testID="books-send-to-address"
        />
      </Group>
    </>
  );
}

function searchText({ data, isFetching, isError, error }: ReturnType<typeof useReaders>): string {
  if (isFetching) return 'Searching… On the Picco, open Transfer.';
  if (error instanceof ReaderConnectionError && error.kind === 'hidden')
    return booksErrorText(error);
  if (isError) return 'The search did not work. Try again, or type the address.';
  if (data?.length) return 'Tap your Picco to send.';
  return 'No Picco found. Open Transfer on it, on the same Wi-Fi as this phone, and search again. If that does not help, type its address: your router lists it.';
}

function ThroughCloud({ onSend }: { onSend: () => void }) {
  const account = useBooxAccount();
  return (
    <Group title="Through the cloud">
      <ThemedText type="footnote">
        Works from anywhere. The Picco gets it from Transfer, Cloud. The file goes to BOOX’s server.
      </ThemedText>
      {account.data ? (
        <TextButton
          label="Send through the cloud"
          align="start"
          onPress={onSend}
          testID="books-send-cloud"
        />
      ) : (
        <LinkRow
          title="Connect your BOOX account"
          onPress={() => router.push('/books/account')}
          testID="books-send-connect"
        />
      )}
    </Group>
  );
}

const styles = StyleSheet.create({
  going: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.five },
});
