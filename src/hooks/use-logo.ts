import { useAppSettings } from '@/hooks/use-app-settings';
import { defaultLogo, type LogoId } from '@/utils/logos';

/** The logo chosen in Settings; the usual one until settings are read, or if they can't be. */
export function useLogo(): LogoId {
  return useAppSettings().data?.logo ?? defaultLogo;
}
