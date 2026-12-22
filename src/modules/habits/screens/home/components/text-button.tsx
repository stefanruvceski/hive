import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout } from '@/constants/theme';

type Props = {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  /** Names the target for a screen reader when the label alone is ambiguous in a list. */
  accessibilityLabel?: string;
  testID: string;
};

/**
 * Plain text action (Archive, Restore, Delete permanently): 48 pt high, teal or red. The shared
 * `TextButton` with a name of its own for a screen reader, which a list of them needs.
 */
export function TextButton({ label, onPress, destructive, accessibilityLabel, testID }: Props) {
  const ripple = useRipple();
  return (
    <Pressable
      role="button"
      aria-label={accessibilityLabel ?? label}
      onPress={onPress}
      android_ripple={ripple}
      testID={testID}
      style={({ pressed }) => [styles.button, pressFade(pressed)]}>
      <ThemedText type="action" themeColor={destructive ? 'danger' : 'accentText'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: Layout.minTouchAndroid,
    paddingHorizontal: Layout.listRow.paddingHorizontal,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
