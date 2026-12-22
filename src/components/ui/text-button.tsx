import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';

type Props = {
  label: string;
  onPress: () => void;
  /** Red, for an action that removes something. */
  destructive?: boolean;
  /** Dimmed and inert, but still announced. */
  disabled?: boolean;
  /** `start` lines up with the text above it; `center` (default) for one that stands alone. */
  align?: 'start' | 'center';
  testID: string;
};

/** A quiet action written in teal ("Undo", "Cancel", "Add item"), at least 48 high. */
export function TextButton({
  label,
  onPress,
  destructive = false,
  disabled = false,
  align = 'center',
  testID,
}: Props) {
  const ripple = useRipple();
  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      android_ripple={ripple}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        align === 'start' ? styles.start : styles.center,
        disabled && styles.disabled,
        pressFade(pressed),
      ]}>
      <ThemedText type="action" themeColor={destructive ? 'danger' : 'accentText'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: Layout.minTouchAndroid,
    minWidth: Layout.minTouchAndroid,
    justifyContent: 'center',
  },
  center: { alignItems: 'center', paddingHorizontal: Spacing.three },
  start: { alignItems: 'flex-start', alignSelf: 'flex-start' },
  disabled: { opacity: 0.4 },
});
