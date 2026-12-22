import * as Brightness from 'expo-brightness';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useFocusEffect } from 'expo-router';
import { AppState, Platform } from 'react-native';

const awakeTag = 'wallet-card';

/**
 * Full screen brightness, and a screen that stays on, while the screen is focused and the app is
 * in front, so the code scans at the till even after a wait in the queue; the previous brightness
 * comes back when the user leaves or switches apps. Failures are ignored: a dim barcode still
 * works.
 */
export function useFullBrightness() {
  // A module-level function is the same object on every render, with or without React Compiler,
  // so the effect runs on focus and blur only (an inline callback would re-run it every render).
  useFocusEffect(brightenWhileFocused);
}

function brightenWhileFocused() {
  let previous: number | null = null;
  let raised = false;
  let active = true;

  const raise = async () => {
    if (raised) return;
    raised = true;
    activateKeepAwakeAsync(awakeTag).catch(() => undefined);
    try {
      previous ??= await Brightness.getBrightnessAsync();
      if (active) await Brightness.setBrightnessAsync(1);
    } catch {
      previous = null;
    }
  };
  const restore = async () => {
    if (!raised) return;
    raised = false;
    deactivateKeepAwake(awakeTag).catch(() => undefined);
    try {
      if (Platform.OS === 'android') await Brightness.restoreSystemBrightnessAsync();
      else if (previous !== null) await Brightness.setBrightnessAsync(previous);
    } catch {
      // Nothing to restore.
    }
  };

  void raise();
  const subscription = AppState.addEventListener('change', (state) => {
    void (state === 'active' ? raise() : restore());
  });
  return () => {
    active = false;
    subscription.remove();
    void restore();
  };
}
