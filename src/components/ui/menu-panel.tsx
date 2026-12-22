import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui/icon';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Effects, Layout, Spacing } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';

export type MenuItem = {
  label: string;
  icon?: IconName;
  /** Red, for an action that removes something. */
  destructive?: boolean;
  onPress: () => void;
  testID: string;
};

/** What the menu belongs to, in window coordinates; a point has no width or height. */
export type MenuAnchor = { x: number; y: number; width?: number; height?: number };

type Props = {
  /** What the menu is about ("Money"), above its items. */
  title?: string;
  items: readonly MenuItem[];
  /** Null until it is known: the menu then opens at the top end, under the status bar. */
  anchor: MenuAnchor | null;
  onClose: () => void;
  testID: string;
};

/**
 * A menu over the whole window: a tap beside it closes it. It hangs under what it belongs to, or
 * stands above it in the lower half of the window (the Dock), on the side with more room. The
 * caller decides what carries it: a `Modal` (`OverflowMenu`) or a full-size view.
 */
export function MenuPanel({ title, items, anchor, onClose, testID }: Props) {
  const theme = useTheme();
  const scheme = useThemeName();
  const ripple = useRipple();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const at = anchor ?? { x: width, y: insets.top, height: Layout.control.size };
  const top = at.y;
  const bottom = at.y + (at.height ?? 0);
  const above = (top + bottom) / 2 > height / 2;
  const room = above ? top - insets.top : height - bottom - insets.bottom;
  const atEnd = at.x + (at.width ?? 0) / 2 > width / 2;

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal onAccessibilityEscape={onClose}>
      <Pressable
        role="button"
        aria-label="Close menu"
        onPress={onClose}
        style={StyleSheet.absoluteFill}
        testID={`${testID}-close`}
      />
      <View
        role="menu"
        aria-label={title}
        testID={`${testID}-menu`}
        style={[
          styles.panel,
          above ? { bottom: height - top + Spacing.two } : { top: bottom + Spacing.two },
          // Physical sides: the anchor is a measured place, not a direction.
          atEnd
            ? {
                right: Math.max(insets.right + Layout.screenMargin, width - at.x - (at.width ?? 0)),
              }
            : { left: Math.max(insets.left + Layout.screenMargin, at.x) },
          {
            maxHeight: Math.max(Layout.minTouchAndroid * 2, room - Spacing.four),
            backgroundColor: theme.background,
            borderColor: theme.controlBorder,
            boxShadow: Effects[scheme].barShadow,
          },
        ]}>
        <ScrollView>
          {title ? (
            <ThemedText type="footnote" style={styles.title}>
              {title}
            </ThemedText>
          ) : null}
          {items.map((item) => (
            <Pressable
              key={item.testID}
              role="menuitem"
              aria-label={item.label}
              android_ripple={ripple}
              onPress={() => {
                onClose();
                item.onPress();
              }}
              testID={item.testID}
              style={({ pressed }) => [styles.item, pressFade(pressed)]}>
              {item.icon ? (
                <Icon
                  name={item.icon}
                  size={Layout.control.glyph}
                  tintColor={item.destructive ? theme.danger : theme.controlGlyph}
                />
              ) : null}
              <ThemedText themeColor={item.destructive ? 'danger' : 'text'}>
                {item.label}
              </ThemedText>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    minWidth: 200,
    maxWidth: '80%',
    borderRadius: Layout.radius.row,
    borderWidth: 1,
    overflow: 'hidden',
  },
  title: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  item: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
