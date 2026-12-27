import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormError } from '@/components/ui/form-error';
import { Field, Group, LinkRow } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QrCode } from '@/components/ui/qr-code';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { BarcodeColors, Spacing } from '@/constants/theme';
import { serviceMessage } from '@/lib/service-error';
import { goBack } from '@/utils/navigation';
import { qrGrid } from '@/utils/qr';

import {
  stopLogin,
  useChooseFeeder,
  useFeederAccount,
  useFoundFeeders,
  useLoginState,
  useStartLogin,
} from '../../data/account-queries';
import { useFeederStatus } from '../../data/status-queries';

/** Signing in to Tuya with its own app, then choosing the feeder. */
export function FeederConnect() {
  const account = useFeederAccount();
  const status = useFeederStatus();
  // A login that ran out is still there, but only a new one helps.
  const again = status.data?.signIn === true;
  const [signedIn, setSignedIn] = useState(false);
  const choosing = signedIn || account.data === 'choose' || (account.data === 'ready' && !again);
  return (
    <ModuleScreen id="feeder-connect" title={choosing ? 'Choose a feeder' : 'Connect'}>
      <QueryGate queries={[account, status]} id="feeder-connect-account">
        {choosing ? <Choose /> : <SignIn onDone={() => setSignedIn(true)} />}
      </QueryGate>
    </ModuleScreen>
  );
}

function SignIn({ onDone }: { onDone: () => void }) {
  const start = useStartLogin();
  const [userCode, setUserCode] = useState('');
  const [attempt, setAttempt] = useState(0);
  // The code dies with the screen.
  useEffect(() => stopLogin, []);
  const ask = () => start.mutate(userCode, { onSuccess: () => setAttempt((count) => count + 1) });
  const error = start.isError ? (
    <FormError message={serviceMessage(start.error, 'Tuya')} testID="feeder-login-error" />
  ) : null;

  if (attempt > 0 && start.data !== undefined) {
    return (
      <Scan
        key={attempt}
        attempt={attempt}
        code={start.data}
        onNew={ask}
        busy={start.isPending}
        onDone={onDone}
      />
    );
  }
  return (
    <>
      <Group title="Your user code">
        <ThemedText type="hint">
          In the Smart Life or Tuya Smart app open Me, then the settings gear, then Account and
          Security. The User Code is at the bottom.
        </ThemedText>
        <Field
          label="User Code"
          value={userCode}
          onChangeText={setUserCode}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={40}
          testID="feeder-user-code"
        />
        {error}
        <PrimaryButton
          label={start.isPending ? 'Asking Tuya…' : 'Continue'}
          disabled={userCode.trim() === '' || start.isPending}
          onPress={ask}
          testID="feeder-login-start"
        />
      </Group>
      <ThemedText type="footnote">
        Hive signs in the way Home Assistant does, because Tuya has no official way for other apps.
        Tuya can stop it at any time. The feeder’s own schedule doesn’t depend on it. The login
        stays in this phone’s protected storage and is never in a backup.
      </ThemedText>
    </>
  );
}

const steps = [
  'Take a screenshot of this screen.',
  'Open the Tuya app and tap the scanner on its Home page.',
  'Pick the screenshot from the album and confirm the sign-in.',
  'Come back here.',
];

type ScanProps = {
  attempt: number;
  code: string;
  busy: boolean;
  onNew: () => void;
  onDone: () => void;
};

function Scan({ attempt, code, busy, onNew, onDone }: ScanProps) {
  const login = useLoginState(attempt);
  const grid = qrGrid(code);
  const done = login.data === 'done';
  useEffect(() => {
    if (done) onDone();
  }, [done, onDone]);

  if (login.data === 'expired') {
    return (
      <Group title="This code is over">
        <ThemedText type="hint" testID="feeder-login-expired">
          The sign-in was not confirmed in time.
        </ThemedText>
        <PrimaryButton
          label={busy ? 'Asking Tuya…' : 'New code'}
          disabled={busy}
          onPress={onNew}
          testID="feeder-login-again"
        />
      </Group>
    );
  }
  return (
    <Group title="Scan it with the Tuya app">
      {grid ? (
        <View
          style={styles.code}
          accessible
          role="img"
          aria-label="QR code to sign in"
          testID="feeder-login-code">
          <QrCode grid={grid} testID="feeder-login-path" />
        </View>
      ) : null}
      {steps.map((step, index) => (
        <ThemedText key={step} type="hint">{`${index + 1}. ${step}`}</ThemedText>
      ))}
      {login.isError ? (
        <FormError message={serviceMessage(login.error, 'Tuya')} testID="feeder-login-failed" />
      ) : (
        <ThemedText type="footnote" role="status" testID="feeder-login-waiting">
          Waiting for you to confirm…
        </ThemedText>
      )}
      <TextButton
        label="New code"
        align="start"
        disabled={busy}
        onPress={onNew}
        testID="feeder-login-new"
      />
    </Group>
  );
}

function connected() {
  showSnackbar({ message: 'The feeder is connected.' });
  goBack();
}

/** The account's feeders; the only one is taken without asking. */
function Choose() {
  const found = useFoundFeeders(true);
  const choose = useChooseFeeder();
  const feeders = found.data;
  const only = feeders?.length === 1 && choose.isIdle ? feeders[0] : undefined;
  const { mutate } = choose;
  const place = only?.place;
  useEffect(() => {
    if (place !== undefined) mutate(place, { onSuccess: connected });
  }, [place, mutate]);

  const error = found.error ?? choose.error;
  return (
    <Group title="Feeders in your Tuya account">
      {error ? (
        <>
          <FormError message={serviceMessage(error, 'Tuya')} testID="feeder-choose-error" />
          <TextButton
            label="Try again"
            align="start"
            onPress={() => {
              choose.reset();
              void found.refetch();
            }}
            testID="feeder-choose-again"
          />
        </>
      ) : null}
      {!error && (!feeders || choose.isPending || only) ? (
        <ThemedText type="hint" role="status" testID="feeder-choose-loading">
          Looking for your feeder…
        </ThemedText>
      ) : null}
      {feeders?.length === 0 ? (
        <ThemedText type="hint" testID="feeder-choose-none">
          There is no pet feeder in this account. Add it in the Tuya app first, then try again.
        </ThemedText>
      ) : null}
      {feeders && feeders.length > 1 && !choose.isPending
        ? feeders.map((feeder) => (
            <LinkRow
              key={feeder.place}
              title={feeder.name}
              value={feeder.online ? 'Online' : 'Offline'}
              onPress={() => mutate(feeder.place, { onSuccess: connected })}
              testID={`feeder-choose-${feeder.place}`}
            />
          ))
        : null}
    </Group>
  );
}

const styles = StyleSheet.create({
  code: {
    backgroundColor: BarcodeColors.paper,
    borderRadius: Spacing.three,
    padding: Spacing.two,
    marginVertical: Spacing.two,
  },
});
