// Pressed feedback for rows, chips and text buttons, one look per platform (agent-rules/12 §8):
// Android's ripple, a fade on iOS. Only for pressables without glass inside: a faded glass stops
// blurring on iOS.
import { Platform, type PressableAndroidRippleConfig, StyleSheet } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/** Give it to `android_ripple`. */
export function useRipple(): PressableAndroidRippleConfig {
  return { color: useTheme().ripple };
}

/** Last in a `style={({ pressed }) => […]}` array. */
export function pressFade(pressed: boolean) {
  return pressed && Platform.OS !== 'android' ? styles.pressed : null;
}

const styles = StyleSheet.create({ pressed: { opacity: 0.6 } });
