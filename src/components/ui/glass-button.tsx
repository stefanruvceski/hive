import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

import { GlassSurface } from '@/components/ui/glass-surface';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  /** Per-platform name — a bare SF Symbol string renders nothing on Android (agent-rules/03 §6). */
  icon: Exclude<SymbolViewProps['name'], string>;
  /** Accessible name; the button has no visible text. */
  label: string;
  onPress?: () => void;
  /** Dimmed and inert, but still announced (a Save on an invalid form). */
  disabled?: boolean;
  testID: string;
};

/**
 * Round glass control (Settings, Close, Back), 44 pt. Liquid Glass on iOS 26+, otherwise
 * `GlassSurface`. Pressed feedback fades the glyph only — a faded parent breaks the blur on iOS.
 */
export function GlassButton({ icon, label, onPress, disabled, testID }: Props) {
  const theme = useTheme();

  return (
    <Pressable
      role="button"
      aria-label={label}
      testID={testID}
      aria-disabled={disabled}
      onPress={disabled ? undefined : onPress}
      // 44 pt visible; the slop takes the touch target past Android's 48 dp.
      hitSlop={Spacing.one}
      style={[styles.button, disabled && styles.disabled]}>
      {({ pressed }) => {
        const glyph = (
          <SymbolView
            name={icon}
            size={Layout.control.glyph}
            tintColor={theme.controlGlyph}
            style={pressed && styles.pressed}
          />
        );
        return isLiquidGlassAvailable() ? (
          <GlassView isInteractive style={[StyleSheet.absoluteFill, styles.center, styles.round]}>
            {glyph}
          </GlassView>
        ) : (
          <GlassSurface
            kind="control"
            radius={Layout.control.size / 2}
            style={[StyleSheet.absoluteFill, styles.center]}>
            {glyph}
          </GlassSurface>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: Layout.control.size,
    height: Layout.control.size,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  round: {
    borderRadius: Layout.control.size / 2,
  },
  disabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.5,
  },
});
