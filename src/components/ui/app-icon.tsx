import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { AppTints, type AppTint, Layout } from '@/constants/theme';
import { useThemeEffects, useThemeName } from '@/hooks/use-theme';

type Props = {
  /** Which app color tints the glyph and border. */
  tint: AppTint;
  /** Per-platform name — a bare SF Symbol string renders nothing on Android (agent-rules/03 §6). */
  icon: IconName;
  /** `card` (65) in group cards and folders, `dock` (52) in the Dock, `mini` (30) in a card's fourth spot. */
  size?: 'card' | 'dock' | 'mini';
  /** Below 1 where the window is too narrow for the design's size (a 320 dp phone). */
  scale?: number;
  /**
   * The app's name, for a tile that stands alone. Leave it out inside a button or beside the name:
   * a named image in there makes TalkBack stop twice (agent-rules/12).
   */
  label?: string;
  testID: string;
};

/** Whole points, rounded down, so tiles that fill a card exactly never overflow it. */
function scaled(dims: (typeof Layout.icon)[keyof typeof Layout.icon], scale: number) {
  if (scale >= 1) return dims;
  return {
    size: Math.floor(dims.size * scale),
    radius: Math.round(dims.radius * scale),
    glyph: Math.floor(dims.glyph * scale),
  };
}

/** An app's tile: tinted, not filled — the glyph and a 1 px border carry the app color. */
export function AppIcon({ tint, icon, size = 'card', scale = 1, label, testID }: Props) {
  const scheme = useThemeName();
  const effects = useThemeEffects();
  const color = AppTints[tint][scheme];
  const dims = scaled(Layout.icon[size], scale);

  return (
    <View
      {...(label === undefined
        ? { 'aria-hidden': true }
        : { accessible: true, role: 'img', 'aria-label': label })}
      testID={testID}
      style={[
        styles.tile,
        {
          width: dims.size,
          height: dims.size,
          borderRadius: dims.radius,
          borderColor: color + effects.tileBorderAlpha,
          backgroundImage: effects.tile,
          boxShadow: effects.tileShadow,
        },
      ]}>
      <Icon name={icon} size={dims.glyph} tintColor={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
