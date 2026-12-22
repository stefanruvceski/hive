import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui/icon';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const back: IconName = { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' };
const forward: IconName = { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' };

type Props = {
  /** What is shown now ("November 2026"). */
  label: string;
  /** One step in words, for the buttons' names ("month"). */
  unit: 'month' | 'year';
  onPrevious: () => void;
  /** Left out at the last period there is something to see in. */
  onNext?: () => void;
  /** Test ids: `<idPrefix>-prev`, `-label`, `-next`. */
  idPrefix: string;
};

/** ‹ November 2026 ›: steps through months or years. */
export function Stepper({ label, unit, onPrevious, onNext, idPrefix }: Props) {
  return (
    <View style={styles.stepper}>
      <Arrow
        name={`Previous ${unit}`}
        icon={back}
        onPress={onPrevious}
        testID={`${idPrefix}-prev`}
      />
      <ThemedText type="headline" role="heading" style={styles.label} testID={`${idPrefix}-label`}>
        {label}
      </ThemedText>
      <Arrow name={`Next ${unit}`} icon={forward} onPress={onNext} testID={`${idPrefix}-next`} />
    </View>
  );
}

function Arrow({
  name,
  icon,
  onPress,
  testID,
}: {
  name: string;
  icon: IconName;
  onPress?: () => void;
  testID: string;
}) {
  const theme = useTheme();
  const ripple = useRipple();
  return (
    <Pressable
      role="button"
      aria-label={name}
      aria-disabled={!onPress}
      disabled={!onPress}
      onPress={onPress}
      android_ripple={ripple}
      testID={testID}
      style={({ pressed }) => [styles.arrow, !onPress && styles.disabled, pressFade(pressed)]}>
      <Icon name={icon} size={Layout.control.glyph} tintColor={theme.accentText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  label: { flexShrink: 1, textAlign: 'center' },
  arrow: {
    minWidth: Layout.minTouchAndroid,
    minHeight: Layout.minTouchAndroid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.35 },
});
