// The one way to change Hive's icon on the phone: the native module in modules/app-icon, with the
// icons that plugins/with-android-app-icons.js puts in the build (docs/decisions/0011).
import { requireOptionalNativeModule } from 'expo';

import type { LogoId } from '@/utils/logos';

type AppIconModule = { set(id: string): Promise<boolean> };

const native = () => requireOptionalNativeModule<AppIconModule>('AppIcon');

/** False on iOS: the native part is written for Android only. */
export const canChangeAppIcon = (): boolean => native() !== null;

/**
 * Shows this logo as the app's icon. Does nothing when it is there already, or when the phone can't
 * change it; throws when the phone could and didn't.
 */
export async function setAppIcon(logo: LogoId): Promise<void> {
  await native()?.set(logo);
}
