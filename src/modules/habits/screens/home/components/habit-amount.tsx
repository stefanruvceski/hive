import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui/icon';
import { Layout } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { liftHaptic, tapHaptic } from '@/lib/haptics';

import { amountProgress, shortAmount } from '../../../domain/goal';

type Props = {
  /** Accessible name; the row shows the habit's name. */
  label: string;
  /** Logged today, if anything. */
  amount?: number;
  target: number;
  /** The stored outcome of the day, when known: it wins over today's target. */
  done?: boolean;
  /** A habit to quit: `target` is a limit. Staying under shows the amount; over it turns red. */
  quit?: boolean;
  /** The habit's own color. */
  color: string;
  /** The amount in words ("3 of 8 glasses"), and what a tap and a long press do. */
  value?: string;
  hint?: string;
  /** Adds one step. */
  onPress: () => void;
  /** Opens the amount sheet, to type a number or take some back. */
  onLongPress?: () => void;
  testID: string;
};

// The circle is 34; the slop brings the touch target to 48 (agent-rules/12, review-lessons L-007).
const SIZE = 34;
const hitSlop = { top: 7, bottom: 7, left: 7, right: 7 };
/** What the circle and its slop take at the end of a row: a long press there is not a drag. */
export const amountInset = SIZE + hitSlop.left + Layout.listRow.paddingHorizontal;

/**
 * The "done today" control of a measurable habit: a circle that fills from the bottom as the amount
 * grows, shows the amount (or + before any), and turns into a filled check at the target. A tap adds a
 * step; holding it opens the sheet.
 */
export function HabitAmount({
  label,
  amount,
  target,
  done: reached,
  quit = false,
  color,
  value,
  hint,
  onPress,
  onLongPress,
  testID,
}: Props) {
  const theme = useTheme();
  const progress = amount === undefined ? 0 : amountProgress(amount, target);
  const done = !quit && (reached ?? progress >= 1);
  const over = quit && amount !== undefined && amount > target;
  const ring = over ? theme.danger : color;

  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-valuetext={value}
      accessibilityHint={hint}
      hitSlop={hitSlop}
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      onLongPress={
        onLongPress &&
        (() => {
          liftHaptic();
          onLongPress();
        })
      }
      testID={testID}
      style={({ pressed }) => [
        styles.circle,
        { borderColor: ring, backgroundColor: done ? color : theme.control },
        pressed && styles.pressed,
      ]}>
      {!done && progress > 0 && (
        <View
          style={[styles.fill, { backgroundColor: `${ring}66`, height: `${progress * 100}%` }]}
        />
      )}
      {done ? (
        <View testID={`${testID}-done`}>
          <Icon
            name={{ ios: 'checkmark', android: 'check', web: 'check' }}
            size={Layout.control.glyph}
            tintColor={theme.background}
          />
        </View>
      ) : (
        <ThemedText
          type="footnote"
          themeColor={over ? 'danger' : 'text'}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.3}>
          {amount === undefined ? '+' : shortAmount(amount)}
        </ThemedText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
  },
  pressed: {
    opacity: 0.6,
  },
});
