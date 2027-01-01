import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Field, Group } from '@/components/ui/form-fields';
import { KeyValueRow } from '@/components/ui/key-value-row';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Layout } from '@/constants/theme';
import { useSubmitGuard } from '@/hooks/use-submit-guard';

import {
  useBooxAccount,
  useConnectBoox,
  useDevices,
  useDisconnectBoox,
  useOpub,
  useSetOpub,
} from '../../data/account-queries';
import { CODE_PAGE } from '../../data/boox-client';
import { booksErrorText } from '../../domain/errors';

/** The BOOX account: what it is for, connecting it, and what goes with it. */
export function BooksAccount() {
  const account = useBooxAccount();
  return (
    <ModuleScreen id="books-account" title="BOOX account">
      <QueryGate queries={[account]} id="books-account">
        {account.data ? <Connected email={account.data} /> : <Connect />}
      </QueryGate>
    </ModuleScreen>
  );
}

function Connect() {
  const connect = useConnectBoox();
  const guard = useSubmitGuard();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const askForCode = () =>
    openBrowserAsync(CODE_PAGE).catch(() =>
      showSnackbar({ message: 'The page could not be opened.', tone: 'error' }),
    );
  const submit = () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter the email of your account.');
    if (!/^\d{4,8}$/.test(code.trim())) return setError('Enter the code from the email.');
    setError(undefined);
    guard((release) =>
      connect.mutate(
        { email, code },
        {
          onSuccess: () => showSnackbar({ message: 'Your BOOX account is connected.' }),
          onError: (problem) => setError(booksErrorText(problem)),
          onSettled: release,
        },
      ),
    );
  };
  return (
    <>
      <ThemedText type="body" themeColor="textSecondary">
        For sending through the cloud, and for the to-dos and countdowns on the Picco. Sending over
        Wi-Fi works without it.
      </ThemedText>
      <Group title="1. Ask for a code">
        <ThemedText type="footnote">
          On a phone BOOX’s page only offers its app. Open the browser’s menu, turn on “Desktop
          site” and tap Profile at the bottom left. Or open booxtiles.com/login on a computer.
        </ThemedText>
        <ThemedText type="footnote">
          Enter your email, tick the box at the bottom and tap “Get code”. Then come back here with
          the code from the email: don’t type it there, it works only once.
        </ThemedText>
        <TextButton
          label="Open booxtiles.com"
          align="start"
          onPress={() => void askForCode()}
          testID="books-account-page"
        />
      </Group>
      <Group title="2. Enter it here">
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          testID="books-account-email"
        />
        <Field
          label="Code from the email"
          value={code}
          onChangeText={setCode}
          onSubmitEditing={submit}
          keyboardType="number-pad"
          maxLength={8}
          error={error}
          testID="books-account-code"
        />
      </Group>
      <PrimaryButton
        label={connect.isPending ? 'Connecting…' : 'Connect'}
        disabled={connect.isPending}
        onPress={submit}
        testID="books-account-connect"
      />
      <ThemedText type="footnote">
        Hive never sees your password. The sign-in stays on this phone, in its protected storage,
        and is never in a backup. This is not an official way in: BOOX can close it at any time.
      </ThemedText>
    </>
  );
}

function Connected({ email }: { email: string }) {
  const devices = useDevices(true);
  const disconnect = useDisconnectBoox();
  return (
    <>
      <Group title="Connected">
        <KeyValueRow label="Account" value={email} testID="books-account-name" />
        {devices.data?.map(({ id, name }) => (
          <KeyValueRow key={id} label="Reader" value={name} />
        ))}
        {devices.isError ? (
          <ThemedText type="footnote" testID="books-account-devices-error">
            {booksErrorText(devices.error)}
          </ThemedText>
        ) : null}
        <TextButton
          label="Disconnect"
          align="start"
          destructive
          disabled={disconnect.isPending}
          onPress={() =>
            disconnect.mutate(undefined, {
              onError: () =>
                showSnackbar({ message: 'Could not disconnect it. Try again.', tone: 'error' }),
            })
          }
          testID="books-account-disconnect"
        />
      </Group>
      <OwnFormat />
    </>
  );
}

function OwnFormat() {
  const opub = useOpub();
  const set = useSetOpub();
  return (
    <Group title="Sending through the cloud">
      <View style={styles.row}>
        <ThemedText style={styles.label}>Turn EPUB into BOOX’s own format</ThemedText>
        <ToggleSwitch
          value={opub.data ?? true}
          onValueChange={(value) => set.mutate(value)}
          label="Turn EPUB into BOOX’s own format"
          testID="books-account-opub"
        />
      </View>
      <ThemedText type="footnote">
        BOOX’s server does it. Pages turn faster on the Picco; the book on your shelf stays an EPUB.
      </ThemedText>
    </Group>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.listRow.gap,
    minHeight: Layout.listRow.minHeight,
  },
  label: { flex: 1 },
});
