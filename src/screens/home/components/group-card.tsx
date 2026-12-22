import { type Href, router } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppButton, type AppMenu } from '@/components/app-button';
import { AppIcon } from '@/components/ui/app-icon';
import { GlassCard } from '@/components/ui/glass-card';
import { SectionLabel } from '@/components/ui/section-label';
import { Layout } from '@/constants/theme';
import type { HiveModule } from '@/modules/registry';
import { cardTiles, type HomeGroup } from '@/utils/home-groups';
import { countLabel } from '@/utils/plural';

import { homeGrid } from '../home-metrics';

/** Opens an app, or one of its screens straight away (a shortcut from its menu). */
export type OpenApp = (app: HiveModule, href?: Href) => void;

type Props = {
  group: HomeGroup<HiveModule>;
  /** The group's apps, most used first. */
  ranked: readonly HiveModule[];
  onOpen: OpenApp;
  onMenu: (menu: AppMenu) => void;
};

/** Small icons shown in the fourth spot (2×2). */
const MINIS = 4;

/**
 * App Library-style group card (Main.dc.html), the group name under it. Four apps or fewer: each
 * tile opens its app. More: the three most used stay big and the rest shrink into the fourth spot,
 * which opens the group folder. On a window too narrow for two full cards everything in it scales.
 */
export function GroupCard({ group, ranked, onOpen, onMenu }: Props) {
  const { open, more } = cardTiles(group.apps, ranked);
  const { card, tile } = homeGrid(useWindowDimensions().width);

  return (
    <View style={[styles.item, { width: card }]} testID={`home-group-${group.id}`}>
      <GlassCard
        style={{ width: card, height: card, padding: tile.gap }}
        testID={`home-group-${group.id}-card`}>
        <View style={[styles.tiles, { gap: tile.gap }]}>
          {open.map((app) => (
            <AppButton
              key={app.id}
              title={app.title}
              onOpen={() => onOpen(app)}
              quickActions={app.quickActions}
              onQuickAction={(action) => onOpen(app, action.href)}
              onCustomize={() =>
                router.push({ pathname: '/customize', params: { group: group.id } })
              }
              onMenu={onMenu}
              testID={`home-open-${app.id}`}>
              <AppIcon
                tint={app.tint}
                icon={app.icon}
                scale={tile.scale}
                testID={`home-app-${app.id}`}
              />
            </AppButton>
          ))}
          {more.length > 0 && (
            <Pressable
              role="button"
              aria-label={`${group.name}: show all ${countLabel(group.apps.length, 'app')}`}
              onPress={() => router.push({ pathname: '/group/[id]', params: { id: group.id } })}
              testID={`home-group-${group.id}-more`}>
              {({ pressed }) => (
                <View
                  style={[
                    styles.minis,
                    { width: tile.size, height: tile.size },
                    pressed && styles.pressed,
                  ]}>
                  {more.slice(0, MINIS).map((app) => (
                    <AppIcon
                      key={app.id}
                      tint={app.tint}
                      icon={app.icon}
                      size="mini"
                      scale={tile.scale}
                      testID={`home-mini-${app.id}`}
                    />
                  ))}
                </View>
              )}
            </Pressable>
          )}
        </View>
      </GlassCard>
      <SectionLabel variant="group" testID={`home-group-${group.id}-name`}>
        {group.name}
      </SectionLabel>
    </View>
  );
}

const styles = StyleSheet.create({
  item: {
    alignItems: 'center',
    gap: Layout.groupLabelGap,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  // Four 30 pt icons in one 65 pt tile: 30 · 5 · 30.
  minis: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'space-between',
    justifyContent: 'space-between',
  },
  pressed: {
    opacity: 0.6,
  },
});
