import { useEffect, useRef } from 'react';

import { showSnackbar } from '@/components/ui/snackbar';
import { useAppSettings } from '@/hooks/use-app-settings';
import { setAppIcon } from '@/lib/app-icon';
import { logAppError } from '@/lib/error-log';

/**
 * Renders nothing. Keeps the icon on the phone the same as the logo chosen in Settings: when it
 * changes, and at every start, so an icon that could not change then gets another try.
 */
export function AppIconSync() {
  const logo = useAppSettings().data?.logo;
  const started = useRef(false);

  useEffect(() => {
    if (!logo) return;
    // At a start nobody has just asked for it, so a failure is only written down.
    const chosenNow = started.current;
    started.current = true;
    setAppIcon(logo).catch((error: unknown) => {
      logAppError('app-icon', error);
      if (chosenNow) {
        showSnackbar({ tone: 'error', message: "Couldn't change the icon on your phone." });
      }
    });
  }, [logo]);

  return null;
}
