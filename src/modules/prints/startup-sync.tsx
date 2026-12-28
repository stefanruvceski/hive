import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { receiveShared } from './data/shared-photos';

/**
 * Renders nothing. Opens photos that another app shared while Hive was open: a release build gets no
 * link that tells of them (docs/decisions/0012). A share that starts Hive comes in through
 * `src/app/+native-intent.ts`.
 */
export function PrintsStartupSync() {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const share = state === 'active' ? receiveShared() : null;
      if (share) router.push({ pathname: '/prints/shared/[share]', params: { share } });
    });
    return () => subscription.remove();
  }, []);
  return null;
}
