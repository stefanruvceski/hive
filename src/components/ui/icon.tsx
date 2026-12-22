import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Platform, StyleSheet, useWindowDimensions } from 'react-native';

export type IconProps = SymbolViewProps;
/** Per-platform names — a bare SF Symbol string renders nothing on Android (agent-rules/03 §6). */
export type IconName = Exclude<SymbolViewProps['name'], string>;

/** `SymbolView`'s own default. */
const defaultSize = 24;

/**
 * An icon that keeps its size. On Android `SymbolView` draws a font glyph in a text that follows
 * the phone's text size inside a box that does not, so at 200% the glyph is twice its box and
 * gets cut. The glyph is asked for smaller by the same factor and comes out right.
 */
export function Icon({ size = defaultSize, style, ...rest }: IconProps) {
  const { fontScale } = useWindowDimensions();
  if (Platform.OS !== 'android') return <SymbolView size={size} style={style} {...rest} />;
  return (
    <SymbolView
      size={size / fontScale}
      // Android 14 grows large text less than small text; centering hides the leftover.
      style={[styles.box, { width: size, height: size }, style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
