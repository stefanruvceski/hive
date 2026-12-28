import { useEffect } from 'react';

import { useAppSettings } from '@/hooks/use-app-settings';
import { setAppIcon } from '@/lib/app-icon';
import { logAppError } from '@/lib/error-log';

/**
 * Renders nothing. Keeps the icon on the phone the same as the logo chosen in Settings: asks for it
 * when that changes, and at every start, in case Hive was closed before the icon could change.
 */
export function AppIconSync() {
  const logo = useAppSettings().data?.logo;

  useEffect(() => {
    if (logo) setAppIcon(logo).catch((error: unknown) => logAppError('app-icon', error));
  }, [logo]);

  return null;
}
