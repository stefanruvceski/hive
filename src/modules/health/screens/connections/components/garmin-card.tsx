import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormError } from '@/components/ui/form-error';
import { Field } from '@/components/ui/form-fields';
import { PrimaryButton } from '@/components/ui/primary-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';

import { Card } from '../../../components/card';
import { useGarminCode, useGarminSignIn, useSignOutOfGarmin } from '../../../data/account-queries';
import { serviceMessage } from '../../../data/service-error';

/** The Garmin sign-in: what puts the ticked sets on the watch. */
export function GarminCard({ account }: { account: string | null }) {
  const [open, setOpen] = useState(false);
  const signOut = useSignOutOfGarmin();
  return (
    <Card
      title="Garmin"
      value={account ? 'Signed in ✓' : undefined}
      about="Copies the sets you tick into the strength workout your watch recorded, and sends planned workouts to it."
      testID="health-garmin">
      {account ? (
        <>
          <ThemedText type="hint">{account}</ThemedText>
          <TextButton
            label="Sign out"
            align="start"
            destructive
            disabled={signOut.isPending}
            onPress={() =>
              signOut.mutate(undefined, {
                onError: () =>
                  showSnackbar({ message: 'Could not sign out. Try again.', tone: 'error' }),
              })
            }
            testID="health-garmin-out"
          />
        </>
      ) : open ? (
        <SignIn
          onDone={() => {
            setOpen(false);
            showSnackbar({ message: 'Signed in to Garmin.' });
          }}
        />
      ) : (
        <TextButton
          label="Sign in"
          align="start"
          onPress={() => setOpen(true)}
          testID="health-garmin-in"
        />
      )}
    </Card>
  );
}

function SignIn({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const signIn = useGarminSignIn();
  const sendCode = useGarminCode();
  /** Set once Garmin asks for a code. */
  const [formToken, setFormToken] = useState<string | null>(null);
  const failed = sendCode.error ?? signIn.error;
  const waiting = signIn.isPending || sendCode.isPending;

  return (
    <View style={styles.form}>
      {formToken !== null ? (
        <>
          <ThemedText type="hint">
            Garmin sent you a code, or your authenticator app shows one.
          </ThemedText>
          <Field
            label="Code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoFocus
            maxLength={12}
            testID="health-garmin-code"
          />
          <PrimaryButton
            label={waiting ? 'Checking…' : 'Continue'}
            disabled={code.trim() === '' || waiting}
            onPress={() =>
              sendCode.mutate({ account: email, code, formToken }, { onSuccess: onDone })
            }
            testID="health-garmin-continue"
          />
        </>
      ) : (
        <>
          <Field
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            testID="health-garmin-email"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            testID="health-garmin-password"
          />
          <PrimaryButton
            label={waiting ? 'Signing in…' : 'Sign in'}
            disabled={email.trim() === '' || password === '' || waiting}
            onPress={() =>
              signIn.mutate(
                { account: email, password },
                {
                  onSuccess: (result) => {
                    // Never kept, not even while the code is typed: the mutation remembers it too.
                    setPassword('');
                    signIn.reset();
                    if (result.step === 'done') onDone();
                    else setFormToken(result.formToken);
                  },
                },
              )
            }
            testID="health-garmin-submit"
          />
        </>
      )}
      {failed ? (
        <FormError message={serviceMessage(failed, 'Garmin')} testID="health-garmin-error" />
      ) : null}
      <ThemedText type="footnote">
        The password goes to Garmin only and is never saved. Garmin has no official way to do this,
        so it may stop working after a change on their side.
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: Spacing.two } });
