import type { Href } from 'expo-router';
import type { ReactNode } from 'react';
import {
  type GestureResponderEvent,
  Pressable,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

import type { IconName } from '@/components/ui/icon';
import type { MenuAnchor, MenuItem } from '@/components/ui/menu-panel';
import { liftHaptic } from '@/lib/haptics';

/** An app's menu, open at the finger that long-pressed its tile. */
export type AppMenu = { title: string; items: readonly MenuItem[]; anchor: MenuAnchor };

/** A shortcut into an app, from the registry ("New entry"). `id` is unique across the apps. */
export type QuickAction = { id: string; label: string; icon: IconName; href: Href };

type Props = {
  title: string;
  onOpen: () => void;
  /** The first entries of its menu. */
  quickActions?: readonly QuickAction[];
  onQuickAction: (action: QuickAction) => void;
  /** The menu's last entry, "Customize Home". */
  onCustomize: () => void;
  /** Shows the menu; the screen draws it over everything it has. */
  onMenu: (menu: AppMenu) => void;
  style?: StyleProp<ViewStyle>;
  testID: string;
  children: ReactNode;
};

const customize = 'customize-home';

/**
 * An app's tile as a button, on Home, in the Dock and in a group folder: a tap opens the app, a
 * long press its shortcuts. A screen reader has the same shortcuts as actions of the tile.
 */
export function AppButton({
  title,
  onOpen,
  quickActions = [],
  onQuickAction,
  onCustomize,
  onMenu,
  style,
  testID,
  children,
}: Props) {
  const showMenu = (event: GestureResponderEvent) => {
    liftHaptic();
    const { pageX, pageY } = event.nativeEvent;
    onMenu({
      title,
      anchor: { x: pageX ?? 0, y: pageY ?? 0 },
      items: [
        ...quickActions.map((action) => ({
          label: action.label,
          icon: action.icon,
          onPress: () => onQuickAction(action),
          testID: `app-menu-${action.id}`,
        })),
        {
          label: 'Customize Home',
          icon: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' } as const,
          onPress: onCustomize,
          testID: 'app-menu-customize',
        },
      ],
    });
  };

  return (
    <Pressable
      role="button"
      aria-label={`Open ${title}`}
      onPress={onOpen}
      onLongPress={showMenu}
      accessibilityActions={[
        ...quickActions.map(({ id, label }) => ({ name: id, label })),
        { name: customize, label: 'Customize Home' },
      ]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        const action = quickActions.find(({ id }) => id === actionName);
        if (action) onQuickAction(action);
        else if (actionName === customize) onCustomize();
      }}
      style={style}
      testID={testID}>
      {/* Pressed fades the tile, never glass behind it (iOS stops blurring under opacity). */}
      {({ pressed }) => <View style={pressed && styles.pressed}>{children}</View>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
});
