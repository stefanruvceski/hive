import { Platform } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';

import { Card } from '../../../components/card';
import { SwitchRow } from '../../../components/switch-row';
import { openPhoneHealthSettings } from '../../../data/health-connect';
import { useConnectPhoneHealth } from '../../../data/sync';
import type { HealthData } from '../../../domain/health-data';

/** Health Connect: sleep stages, steps and more from the phone, and workouts for other apps. */
export function PhoneHealthCard({ data, status }: { data: HealthData; status: string | null }) {
  const connect = useConnectPhoneHealth();
  if (Platform.OS !== 'android') return null;
  const on = data.prefs.healthConnect;
  return (
    <Card title="Health Connect" testID="health-phone">
      <SwitchRow
        title="Read and share"
        about="Sleep stages, steps, HRV and weight come in. Strength workouts go out to your other apps."
        value={on}
        onChange={(next) =>
          connect.mutate(next, {
            onSuccess: (allowed) => {
              if (next && !allowed) {
                showSnackbar({
                  message: 'Health Connect allowed nothing. Check it in the phone’s settings.',
                  tone: 'error',
                });
              }
            },
            onError: () =>
              showSnackbar({ message: 'Health Connect did not answer.', tone: 'error' }),
          })
        }
        testID="health-phone-on"
      />
      {on && status ? <ThemedText type="hint">{status}</ThemedText> : null}
      {on ? (
        <TextButton
          label="Permissions"
          align="start"
          onPress={openPhoneHealthSettings}
          testID="health-phone-permissions"
        />
      ) : null}
    </Card>
  );
}
