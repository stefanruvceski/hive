import { router } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppButton, type AppMenu } from '@/components/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Icon } from '@/components/ui/icon';
import { Layout } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { HiveModule } from '@/modules/registry';

import { dockScale } from '../home-metrics';
import type { OpenApp } from './group-card';

type Props = {
  pinned: readonly HiveModule[];
  /** Distance from the screen bottom. */
  bottom: number;
  onOpen: OpenApp;
  onMenu?: (menu: AppMenu) => void;
};

/**
 * The Dock: pinned apps (one tap opens them), a divider and the Customize button (Main.dc.html),
 * which opens Customize Home (#31). Shrinks a little where four pinned apps would not fit.
 */
export function Dock({ pinned, bottom, onOpen, onMenu = () => {} }: Props) {
  const theme = useTheme();
  const scale = dockScale(useWindowDimensions().width, pinned.length);
  const button = Math.floor(Layout.dock.customize * scale);

  return (
    <View pointerEvents="box-none" style={[styles.anchor, { bottom }]}>
      <GlassSurface
        kind="dock"
        radius={Layout.radius.dock}
        role="toolbar"
        aria-label="Pinned apps"
        style={[
          styles.dock,
          pinned.length === 0 && styles.alone,
          scale < 1 && { gap: Math.floor(Layout.dock.gap * scale) },
        ]}
        testID="home-dock">
        {pinned.map((app) => (
          <AppButton
            key={app.id}
            title={app.title}
            onOpen={() => onOpen(app)}
            quickActions={app.quickActions}
            onQuickAction={(action) => onOpen(app, action.href)}
            onCustomize={() => router.push('/customize')}
            onMenu={onMenu}
            testID={`home-dock-${app.id}`}>
            <AppIcon
              tint={app.tint}
              icon={app.icon}
              size="dock"
              scale={scale}
              testID={`home-dock-${app.id}-icon`}
            />
          </AppButton>
        ))}
        {pinned.length > 0 && <View style={[styles.divider, { backgroundColor: theme.divider }]} />}
        <Pressable
          role="button"
          aria-label="Customize Home"
          onPress={() => router.push('/customize')}
          testID="home-customize"
          style={[
            styles.customize,
            {
              width: button,
              height: button,
              borderRadius: button / 2,
              backgroundColor: theme.accentFill,
              borderColor: theme.accentEdge,
            },
          ]}>
          {({ pressed }) => (
            <View style={pressed && styles.pressed}>
              <Icon
                name={{ ios: 'slider.horizontal.3', android: 'tune', web: 'tune' }}
                size={Layout.dock.glyph}
                tintColor={theme.accentText}
              />
            </View>
          )}
        </Pressable>
      </GlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    start: 0,
    end: 0,
    alignItems: 'center',
  },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.dock.gap,
    paddingVertical: Layout.dock.padding.vertical,
    paddingStart: Layout.dock.padding.start,
    paddingEnd: Layout.dock.padding.end,
  },
  // Only the Customize button: the same space on every side, not the wider start of a row of apps.
  alone: {
    paddingStart: Layout.dock.padding.end,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: Layout.dock.dividerHeight,
  },
  customize: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
