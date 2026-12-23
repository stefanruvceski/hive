import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  /** Accessible name ("More", "15 minutes later"). */
  label: string;
  glyph: string;
  disabled?: boolean;
  onPress: () => void;
  testID: string;
};

/** The round − and + of a number that goes up and down in steps. */
export function StepButton({ label, glyph, disabled = false, onPress, testID }: Props) {
  const theme = useTheme();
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
        styles.step,
        { backgroundColor: theme.control, borderColor: theme.controlBorder },
        disabled && styles.disabled,
        pressFade(pressed),
      ]}>
      <ThemedText type="headline" aria-hidden>
        {glyph}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  step: {
    width: Layout.minTouchAndroid,
    height: Layout.minTouchAndroid,
    borderRadius: Layout.minTouchAndroid / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    // Keeps the ripple inside the circle.
    overflow: 'hidden',
  },
  disabled: { opacity: 0.35 },
});
