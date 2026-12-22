import * as Updates from 'expo-updates';
import { useState } from 'react';
import { Alert } from 'react-native';

import { showSnackbar } from '@/components/ui/snackbar';
import { logAppError } from '@/lib/error-log';

/** Downloads a waiting update; false when there is none. */
async function fetchUpdate(): Promise<boolean> {
  const check = await Updates.checkForUpdateAsync();
  if (!check.isAvailable && !check.isRollBackToEmbedded) return false;
  const update = await Updates.fetchUpdateAsync();
  return update.isNew || update.isRollBackToEmbedded;
}

const restart = () =>
  Updates.reloadAsync().catch((error: unknown) => {
    logAppError('update', error);
    showSnackbar({ message: 'The update opens the next time you start Hive.' });
  });

/** Off in a build that takes no updates over the air (development). */
export const updatesAvailable = Updates.isEnabled === true;

/** "Check for Update": what the app does by itself at start, on request. */
export function useUpdateCheck() {
  const [checking, setChecking] = useState(false);

  const check = async () => {
    setChecking(true);
    try {
      if (await fetchUpdate()) {
        Alert.alert('An update is ready', 'Hive restarts to use it. It takes a second.', [
          { text: 'Later', style: 'cancel' },
          { text: 'Restart Now', onPress: () => void restart() },
        ]);
      } else showSnackbar({ message: 'Hive is up to date.' });
    } catch (error) {
      logAppError('update', error);
      showSnackbar({ message: "Couldn't check. Are you online?", tone: 'error' });
    }
    setChecking(false);
  };

  return { checking, check: () => void check() };
}
