import * as Brightness from 'expo-brightness';
import { useFocusEffect } from 'expo-router';
import { AppState, Platform } from 'react-native';

/**
 * Full screen brightness while the screen is focused and the app is in front, so the code scans
 * at the till; the previous brightness comes back when the user leaves or switches apps. Failures
 * are ignored: a dim barcode still works.
 */
export function useFullBrightness() {
  // React Compiler keeps this callback stable, so it runs on focus, not on every render.
  useFocusEffect(() => {
    let previous: number | null = null;
    let raised = false;
    let active = true;

    const raise = async () => {
      if (raised) return;
      raised = true;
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
  });
}
