import { router } from 'expo-router';
import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { Field, Group, LinkRow } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { useSubmitGuard } from '@/hooks/use-submit-guard';
import { goBack } from '@/utils/navigation';

import { useBooxAccount, useSendPage } from '../../data/account-queries';
import { parsePage } from '../../domain/address';
import { booksErrorText } from '../../domain/errors';

/** Sends an article from the web to the reader: BOOX reads the page and makes it a book. */
export function BooksWeb() {
  const account = useBooxAccount();
  const send = useSendPage();
  const guard = useSubmitGuard();
  const [address, setAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const url = parsePage(address);
    if (!url) return setError('Paste the address of a web page.');
    setError(null);
    guard((release) =>
      send.mutate(url, {
        onSuccess: () => {
          showSnackbar({ message: 'Sent. On the Picco, open Transfer and then Cloud.' });
          goBack();
        },
        onError: (problem) => {
          release();
          setError(booksErrorText(problem));
        },
      }),
    );
  };
  return (
    <ModuleScreen id="books-web" title="Send a web page" error={error}>
      <QueryGate queries={[account]} id="books-web-account">
        {account.data ? (
          <>
            <Group>
              <Field
                label="Address"
                value={address}
                onChangeText={setAddress}
                onSubmitEditing={submit}
                placeholder="https://example.com/article"
                keyboardType="url"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={2000}
                testID="books-web-address"
              />
              <ThemedText type="footnote">
                BOOX’s server opens the page, so it works for pages anyone can read without signing
                in.
              </ThemedText>
            </Group>
            <PrimaryButton
              label={send.isPending ? 'Sending…' : 'Send to the Picco'}
              disabled={send.isPending || !address.trim()}
              onPress={submit}
              testID="books-web-send"
            />
          </>
        ) : (
          <Group>
            <ThemedText type="body" themeColor="textSecondary">
              Web pages go to the Picco through BOOX’s cloud.
            </ThemedText>
            <LinkRow
              title="Connect your BOOX account"
              onPress={() => router.push('/books/account')}
              testID="books-web-connect"
            />
          </Group>
        )}
      </QueryGate>
    </ModuleScreen>
  );
}
