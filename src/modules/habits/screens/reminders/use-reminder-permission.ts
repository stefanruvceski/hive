import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { hasReminderPermission } from '../../data/reminder-notifications';

/**
 * Whether Hive may show notifications; null until it is known. Read again whenever the app comes
 * back, because it is changed in the phone's settings.
 */
export function useReminderPermission() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    let mounted = true;
    const check = () =>
      hasReminderPermission().then(
        (granted) => {
          if (mounted) setAllowed(granted);
        },
        // Unknown is not "blocked": nothing is shown.
        () => undefined,
      );
    void check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return { allowed, setAllowed };
}
