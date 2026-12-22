import { BlurView } from 'expo-blur';
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';

import { useWallpaperTarget } from '@/components/ui/wallpaper';
import { Blur } from '@/constants/theme';
import { useTheme, useThemeEffects } from '@/hooks/use-theme';

type Kind = 'glass' | 'control' | 'dock' | 'bar';

type Props = ViewProps & {
  /**
   * `glass` for cards and sheets, `control` for round buttons, `dock` for the Dock capsule, `bar`
   * for Customize's action bar.
   */
  kind: Kind;
  radius: number;
  /** Replaces the kind's border color (a theme color): Customize's Dock and drop-target sections. */
  edgeColor?: string;
  /**
   * Off for rows of a scrolling list: a live blur per row is redrawn on every scroll frame, which
   * drops frames on mid-range phones. The tint, border and highlight stay, so the row still reads
   * as glass over the wallpaper.
   */
  blur?: boolean;
};

/** Which tokens each kind of glass uses. */
function useGlassTokens(kind: Kind) {
  const theme = useTheme();
  const effects = useThemeEffects();
  switch (kind) {
    case 'glass':
      return {
        fill: theme.glass,
        border: theme.glassBorder,
        highlight: effects.glassHighlight,
        shadow: effects.glassShadow,
        blur: Blur.glass,
      };
    case 'control':
      return {
        fill: theme.control,
        border: theme.controlBorder,
        highlight: effects.controlHighlight,
        shadow: effects.controlShadow,
        blur: Blur.control,
      };
    case 'dock':
      return {
        fill: theme.dock,
        border: theme.accentEdge,
        highlight: effects.dockHighlight,
        shadow: effects.dockShadow,
        blur: Blur.dock,
      };
    case 'bar':
      return {
        fill: theme.bar,
        border: theme.accentEdge,
        highlight: effects.barHighlight,
        shadow: effects.barShadow,
        blur: Blur.dock,
      };
  }
}

/**
 * The one glass implementation: blur, the token tint, then the border and top-edge highlight drawn
 * above both. Never put `opacity` on it or a parent — iOS can't blur under a faded view; dim the
 * content inside instead. On Android the blur needs a `Wallpaper` ancestor; without one it is the
 * translucent tint alone.
 */
export function GlassSurface({
  kind,
  radius,
  edgeColor,
  blur = true,
  style,
  children,
  ...rest
}: Props) {
  const effects = useThemeEffects();
  const tokens = useGlassTokens(kind);
  const target = useWallpaperTarget();
  // Android blurs only the wallpaper's glow, which is a smooth gradient already: under a card the
  // blur changes next to nothing and costs a render pass per card (about eight on Home). The Dock,
  // bars and round controls keep it.
  const canBlur = blur && (Platform.OS !== 'android' || (target !== null && kind !== 'glass'));
  const round = { borderRadius: radius };

  return (
    <View style={[round, { boxShadow: tokens.shadow }, style]} {...rest}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip, round]}>
        {canBlur && (
          <BlurView
            tint={effects.blurTint}
            intensity={tokens.blur}
            blurMethod="dimezisBlurViewSdk31Plus"
            blurTarget={target ?? undefined}
            style={StyleSheet.absoluteFill}
          />
        )}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: tokens.fill }]} />
      </View>
      {children}
      <View
        pointerEvents="none"
        testID={rest.testID && `${rest.testID}-edge`}
        style={[
          StyleSheet.absoluteFill,
          styles.edge,
          round,
          {
            borderColor: edgeColor ?? tokens.border,
            boxShadow: tokens.highlight,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
  },
  edge: {
    borderWidth: 1,
  },
});
