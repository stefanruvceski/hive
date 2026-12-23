import { useEffect, useEffectEvent, useState } from 'react';
import { AppState } from 'react-native';

type PermissionState = {
  /** Null until it is known. */
  allowed: boolean | null;
  setAllowed: (allowed: boolean) => void;
};

/**
 * Whether the phone allows something, asked with `has`. Asked again whenever the app comes back,
 * because it is changed in the phone's settings.
 */
export function usePermission(has: () => Promise<boolean>): PermissionState {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const ask = useEffectEvent(has);
  useEffect(() => {
    let mounted = true;
    const check = () =>
      ask().then(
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
