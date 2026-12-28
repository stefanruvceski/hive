// The one way to change Hive's icon on the phone: the native module in modules/app-icon, with the
// icons that plugins/with-android-app-icons.js puts in the build (docs/decisions/0011).
import { requireOptionalNativeModule } from 'expo';

import type { LogoId } from '@/utils/logos';

type AppIconModule = { setWhenLeft(id: string): Promise<void> };

const native = () => requireOptionalNativeModule<AppIconModule>('AppIcon');

/** False on iOS: the native part is written for Android only. */
export const canChangeAppIcon = (): boolean => native() !== null;

/**
 * Makes this logo the picture at Hive's launch (Android 12 and up), and the app's icon as soon as the
 * user leaves Hive: Android closes an app whose icon changes. Nothing happens on a phone without the
 * native part.
 */
export async function setAppIcon(logo: LogoId): Promise<void> {
  await native()?.setWhenLeft(logo);
}
