import * as Updates from 'expo-updates';
import { useState } from 'react';
import { Alert, Linking } from 'react-native';

import { showSnackbar } from '@/components/ui/snackbar';
import { logAppError } from '@/lib/error-log';

import { findNewApk } from './new-apk';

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

/** Android downloads and installs it: Hive may not, and the user says yes there. */
const download = (url: string) =>
  Linking.openURL(url).catch((error: unknown) => {
    logAppError('update apk', error);
    showSnackbar({ message: "Couldn't open the browser.", tone: 'error' });
  });

/** What no update over the air can bring: a new app version, to be installed by the user. */
async function lookForApk(): Promise<void> {
  let url: string | null;
  try {
    url = await findNewApk();
  } catch (error) {
    logAppError('update apk', error);
    showSnackbar({
      message: "No update for this version. Couldn't check for a new app version.",
      tone: 'error',
    });
    return;
  }
  if (url === null) {
    showSnackbar({ message: 'Hive is up to date.' });
    return;
  }
  const apk = url;
  Alert.alert(
    'A new app version is ready',
    'Make a backup first. The browser downloads it; open it there to install it over this one. Your data stays. If Android refuses, don’t uninstall Hive: that deletes your data.',
    [
      { text: 'Later', style: 'cancel' },
      { text: 'Download', onPress: () => void download(apk) },
    ],
  );
}

/** Off in a build that takes no updates over the air (development). */
export const updatesAvailable = Updates.isEnabled === true;

/**
 * "Check for Update": what the app does by itself at start, on request. Without an update it also
 * looks for a new preview APK.
 */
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
      } else await lookForApk();
    } catch (error) {
      logAppError('update', error);
      showSnackbar({ message: "Couldn't check. Are you online?", tone: 'error' });
    }
    setChecking(false);
  };

  return { checking, check: () => void check() };
}
