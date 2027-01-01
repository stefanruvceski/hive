import { useState } from 'react';
import { Alert } from 'react-native';

import { CodeScanner } from '@/components/code-scanner';
import { ThemedText } from '@/components/themed-text';
import { Group } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { serviceMessage } from '@/lib/service-error';

import { useConnectPicco, useForgetPicco, usePiccoBox } from '../../data/box-queries';

const SERVICE = 'the Picco’s server';

/** Connects the apps on the Picco with Hive: one code to scan, and workouts go there and back. */
export function BooksReader() {
  const box = usePiccoBox();
  const connect = useConnectPicco();
  const forget = useForgetPicco();
  const [scanning, setScanning] = useState(false);

  const scanned = (code: string) => {
    setScanning(false);
    connect.mutate(code, {
      onSuccess: () => showSnackbar({ message: 'Connected. Your next workout is on its way.' }),
    });
  };
  const confirmForget = () =>
    Alert.alert(
      'Disconnect the Picco?',
      'Workouts stop going to it. What is already in Hive stays.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disconnect', style: 'destructive', onPress: () => forget.mutate() },
      ],
    );

  const problem = connect.error ?? forget.error;
  return (
    <ModuleScreen
      id="books-reader"
      title="Connect the Picco"
      error={problem ? serviceMessage(problem, SERVICE) : null}>
      <QueryGate queries={[box]} id="books-reader-box">
        <Group>
          <ThemedText type="body" testID="books-reader-status">
            {box.data ? 'Your Picco is connected.' : 'Your Picco is not connected yet.'}
          </ThemedText>
          <ThemedText type="footnote">
            Hive sends it the next strength workout, and what you did there comes back into Health.
            It goes through {box.data ? box.data.host : 'the server the Picco uses'}, locked with a
            key that only this phone and the Picco have.
          </ThemedText>
        </Group>
        {box.data ? null : (
          <ThemedText type="body" themeColor="textSecondary">
            On the Picco: Plugins → Trening → Povezi telefon. Then scan the code it shows.
          </ThemedText>
        )}
        <PrimaryButton
          label={connect.isPending ? 'Connecting…' : box.data ? 'Scan a new code' : 'Scan the code'}
          disabled={connect.isPending}
          onPress={() => setScanning(true)}
          testID="books-reader-scan"
        />
        {box.data ? (
          <TextButton
            label="Disconnect"
            destructive
            onPress={confirmForget}
            testID="books-reader-forget"
          />
        ) : null}
      </QueryGate>
      {scanning ? (
        <CodeScanner
          id="books-scanner"
          barcodeTypes={['qr']}
          onScanned={scanned}
          onClose={() => setScanning(false)}
          closeLabel="Cancel"
          hint="Point the camera at the code on the Picco."
          aspect={1}
        />
      ) : null}
    </ModuleScreen>
  );
}
