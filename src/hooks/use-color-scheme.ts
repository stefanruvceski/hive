import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

import { type Appearance as AppearanceSetting, colorSchemeOverride } from '@/utils/app-settings';

export { useColorScheme } from 'react-native';

let applied = false;
const listeners = new Set<() => void>();

/**
 * Applies Settings → Appearance to the whole app, native controls and status bar included.
 * `useColorScheme()` then reports the chosen scheme; System follows the phone again.
 */
export function setAppColorScheme(appearance: AppearanceSetting) {
  Appearance.setColorScheme(colorSchemeOverride(appearance));
  if (applied) return;
  applied = true;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = () => applied;

/** Whether the saved appearance has been applied since the app started. */
export function useAppearanceApplied(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}
