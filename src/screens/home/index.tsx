import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AppMenu } from '@/components/app-button';
import { AppMenuLayer } from '@/components/app-menu-layer';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { TextButton } from '@/components/ui/text-button';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, Spacing } from '@/constants/theme';
import { useAppSettings } from '@/hooks/use-app-settings';
import { useAppUsage, useRecordAppOpen } from '@/hooks/use-app-usage';
import { useHomeLayout } from '@/hooks/use-home-layout';
import { useNow } from '@/hooks/use-now';
import { useNumberFormat } from '@/hooks/use-number-format';
import { useThemeEffects } from '@/hooks/use-theme';
import { useToday } from '@/hooks/use-today';
import { defaultHomeGroups, type HiveModule, hiveModules } from '@/modules/registry';
import { defaultAppSettings } from '@/utils/app-settings';
import { rankByUsage } from '@/utils/app-usage';
import { arrangeHome, type HomeGroup } from '@/utils/home-groups';
import { todayModules } from '@/utils/home-summary';

import { backupReminder } from './backup-reminder';
import { Dock } from './components/dock';
import { GroupCard, type OpenApp } from './components/group-card';
import { HomeEmpty } from './components/home-empty';
import { HomeHeader } from './components/home-header';
import { TodaySection } from './components/today-section';
import type { TodayModule } from './components/today-widget';
import { WelcomeCard } from './components/welcome-card';
import { homeGrid } from './home-metrics';

/**
 * Hive's launcher (docs/design/canvas/Main.dc.html): a fixed header, Today (a summary from each
 * module that has one) and the user's app groups as cards, which scroll under it, and the Dock
 * with pinned apps. At the largest text sizes the header scrolls with the rest: fixed, it would
 * take half of the screen.
 */
export function Home() {
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const [measured, setMeasured] = useState<number | null>(null);
  const [menu, setMenu] = useState<AppMenu | null>(null);
  const [closeMenu] = useState(() => () => setMenu(null));
  const now = useNow();
  const fixed = fontScale < Layout.today.fullWidthAtFontScale;
  const top = insets.top + Layout.home.headerTop;
  // Until the header is measured, one line of each text: the first frame is already in place.
  const { dateLine, titleLine } = Layout.home.header;
  const height = measured ?? top + (dateLine + titleLine) * fontScale + Spacing.half;
  const header = (
    <HomeHeader
      now={now}
      top={top}
      inset={homeGrid(width).inset}
      fixed={fixed}
      onLayout={fixed ? (event) => setMeasured(event.nativeEvent.layout.height) : undefined}
    />
  );

  return (
    <Wallpaper style={styles.container}>
      <HomeContent
        headerHeight={fixed ? height : 0}
        header={fixed ? null : header}
        dockBottom={Math.max(insets.bottom, Layout.dock.bottom)}
        onMenu={setMenu}
      />
      {fixed ? header : null}
      <AppMenuLayer menu={menu} onClose={closeMenu} />
    </Wallpaper>
  );
}

type ContentProps = {
  /** Room to leave for the fixed header; 0 when `header` is part of the content. */
  headerHeight: number;
  header: ReactNode;
  dockBottom: number;
  onMenu: (menu: AppMenu) => void;
};

// Four states, data first (07 §1). The layout is local, so "error" means the database failed.
function HomeContent(props: ContentProps) {
  const { headerHeight, header } = props;
  const { data, error, isError, refetch } = useHomeLayout();

  if (data) {
    const view = arrangeHome(hiveModules, data, defaultHomeGroups);
    if (view.state !== 'apps') {
      return (
        <View style={[styles.container, { paddingTop: headerHeight }]}>
          {header}
          <HomeEmpty reason={view.state} />
        </View>
      );
    }
    return (
      <AppsLayout
        groups={view.groups}
        pinned={view.pinned}
        today={todayModules(hiveModules, data)}
        untouched={data.groups.length === 0 && data.apps.length === 0}
        {...props}
      />
    );
  }
  const offset = { paddingTop: headerHeight };
  if (isError) {
    return (
      <View style={[styles.container, offset]}>
        {header}
        <ErrorState error={error} onRetry={() => void refetch()} testID="home-error" />
      </View>
    );
  }
  return (
    <View style={[styles.container, offset]}>
      {header}
      <LoadingState testID="home-loading" />
    </View>
  );
}

type AppsProps = ContentProps & {
  groups: HomeGroup<HiveModule>[];
  pinned: HiveModule[];
  /** Modules with a Today widget, hidden ones left out. */
  today: TodayModule[];
  /** Nothing was ever arranged in Customize. */
  untouched: boolean;
};

/** Today and the group cards scroll under the header and the Dock, fading out under both. */
function AppsLayout({
  groups,
  pinned,
  today: todayApps,
  untouched,
  headerHeight,
  header,
  dockBottom,
  onMenu,
}: AppsProps) {
  const effects = useThemeEffects();
  // Today waits for settings (no flash when it is off); if they can't be read, the default applies.
  const settings = useAppSettings();
  const showToday = settings.data
    ? settings.data.showToday
    : settings.isError && defaultAppSettings.showToday;
  const today = useToday();
  // Ranking is a nicety: until usage loads (or if it can't be read) cards keep group order.
  const { data: opens } = useAppUsage();
  const usage = opens ?? [];
  // First run: nothing opened, nothing arranged, and the card not closed yet.
  const welcome = settings.data?.welcomeDone === false && opens?.length === 0 && untouched;
  const recordOpen = useRecordAppOpen();
  const openApp: OpenApp = (app, href) => {
    recordOpen.mutate({ moduleId: app.id, today });
    router.push(href ?? app.href);
  };
  // Two columns on a phone; more where the window has room. Today lines up with it.
  const { width: gridWidth } = homeGrid(useWindowDimensions().width);
  // Summaries are finished texts, so Today starts over when numbers are written another way.
  const numberFormat = useNumberFormat();
  const now = useNow();
  const reminder =
    settings.data && opens ? backupReminder(settings.data.lastBackup, opens, today, now) : null;
  const insets = useSafeAreaInsets();

  return (
    <>
      <ScrollView
        // A launcher has no scroll bar: on Android it is a grey strip down the wallpaper's edge.
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: header ? 0 : headerHeight + Layout.home.sectionGap,
            // Room for the Dock where the phone's own bottom inset lifts it above its usual place.
            paddingBottom: Layout.home.scrimBottom + Math.max(0, dockBottom - Layout.dock.bottom),
          },
        ]}
        testID="home-scroll">
        {header}
        {showToday && todayApps.length > 0 && (
          <TodaySection
            key={numberFormat}
            modules={todayApps}
            locked={settings.data?.lockedApps ?? []}
            onOpen={openApp}
            onOpenWeek={() => router.push('/week')}
          />
        )}
        <View aria-label="Apps" style={[styles.grid, { width: gridWidth }]} testID="home-groups">
          {groups.map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              ranked={rankByUsage(group.apps, usage, today)}
              onOpen={openApp}
              onMenu={onMenu}
            />
          ))}
        </View>
        {welcome && <WelcomeCard width={gridWidth} />}
        {reminder !== null && !welcome && (
          <TextButton
            label={reminder}
            onPress={() => router.push('/settings')}
            testID="home-backup-reminder"
          />
        )}
      </ScrollView>
      <View
        pointerEvents="none"
        style={[
          styles.scrimTop,
          {
            height: (header ? insets.top : headerHeight) + Layout.home.scrimTopExtra,
            backgroundImage: effects.scrimTop,
          },
        ]}
      />
      <View
        pointerEvents="none"
        style={[styles.scrimBottom, { backgroundImage: effects.scrimBottom }]}
      />
      <Dock pinned={pinned} bottom={dockBottom} onOpen={openApp} onMenu={onMenu} />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    alignItems: 'center',
    rowGap: Layout.home.sectionGap,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: Layout.gridGapAcross,
    rowGap: Layout.gridGapDown,
  },
  scrimTop: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
  },
  scrimBottom: {
    position: 'absolute',
    bottom: 0,
    start: 0,
    end: 0,
    height: Layout.home.scrimBottom,
  },
});
