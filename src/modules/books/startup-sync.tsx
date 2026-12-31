import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { receiveSharedBooks } from './data/shared-files';

/**
 * Renders nothing. Opens books another app shared while Hive was open: a release build gets no link
 * that tells of them (docs/decisions/0012). A share that starts Hive comes in through
 * `src/app/+native-intent.ts`.
 */
export function BooksStartupSync() {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const share = state === 'active' ? receiveSharedBooks() : null;
      if (share) router.push({ pathname: '/books/shared/[share]', params: { share } });
    });
    return () => subscription.remove();
  }, []);
  return null;
}
