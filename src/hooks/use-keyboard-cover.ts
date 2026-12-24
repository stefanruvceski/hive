import { useEffect, useState } from 'react';
import { Keyboard, type KeyboardMetrics, useWindowDimensions } from 'react-native';

/**
 * How much of the window's bottom the keyboard covers. Unlike `KeyboardAvoidingView`, which only
 * hears a keyboard open, it also knows one that was already up when the component appeared.
 */
export function useKeyboardCover(): number {
  const { height } = useWindowDimensions();
  const [keyboard, setKeyboard] = useState<KeyboardMetrics | null>(
    () => Keyboard.metrics() ?? null,
  );
  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', (event) => setKeyboard(event.endCoordinates)),
      Keyboard.addListener('keyboardDidHide', () => setKeyboard(null)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);
  return keyboard ? Math.max(0, height - keyboard.screenY) : 0;
}
