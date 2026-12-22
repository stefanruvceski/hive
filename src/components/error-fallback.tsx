import { type ErrorBoundaryProps, router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FormError } from '@/components/ui/form-error';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';
import { authenticate } from '@/hooks/use-app-lock';
import { shareDatabaseFile } from '@/lib/db/share-database';
import { logAppError } from '@/lib/error-log';

/** The whole app failed (the database, the root layout). Friendly copy only — never raw errors. */
export function ErrorFallback({ error, retry }: ErrorBoundaryProps) {
  return <Fallback error={error} retry={retry} shareData />;
}

/** One screen failed; the rest of Hive works, so there is a way out of it. */
export function ScreenErrorFallback({ error, retry }: ErrorBoundaryProps) {
  // Home itself has nowhere else to go.
  const onHome = usePathname() === '/' ? undefined : () => router.dismissTo('/');
  return <Fallback error={error} retry={retry} onHome={onHome} />;
}

type FallbackProps = ErrorBoundaryProps & {
  onHome?: () => void;
  /** Offers the database file: with the whole app down, Settings and its backup are out of reach. */
  shareData?: boolean;
};

function Fallback({ error, retry, onHome, shareData = false }: FallbackProps) {
  useEffect(() => logAppError('screen', error), [error]);

  return (
    <ThemedView style={styles.fill} testID="app-error">
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="title" role="heading" style={styles.centerText}>
          Something went wrong.
        </ThemedText>
        <ThemedText type="body" themeColor="textSecondary" style={styles.centerText}>
          {shareData
            ? 'Your data is still on this phone. If it keeps happening, save a copy of the database file before you change anything.'
            : 'Your data is still on this phone. If it keeps happening, use Report a Problem in Settings.'}
        </ThemedText>
        <PrimaryButton label="Try again" testID="app-error-retry" onPress={() => void retry()} />
        {onHome ? (
          <TextButton label="Go to Home" align="center" onPress={onHome} testID="app-error-home" />
        ) : null}
        {shareData ? <ShareDatabase /> : null}
      </ScrollView>
    </ThemedView>
  );
}

function ShareDatabase() {
  const [failed, setFailed] = useState(false);
  const share = async () => {
    setFailed(false);
    // The settings can't be read here, so there is no telling whether an app is locked: always ask.
    if ((await authenticate('Share the database file')) === 'failed') return;
    try {
      await shareDatabaseFile();
    } catch (error) {
      logAppError('share-database', error);
      setFailed(true);
    }
  };

  return (
    <>
      <TextButton
        label="Share database file"
        align="center"
        onPress={() => void share()}
        testID="app-error-share"
      />
      {failed ? (
        <FormError
          type="footnote"
          message="Couldn't share the file. Please try again."
          testID="app-error-share-failed"
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.four,
  },
  centerText: {
    textAlign: 'center',
  },
});
