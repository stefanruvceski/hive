import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AppIconSync } from '@/components/app-icon-sync';
import { AppLockGate, AppLockLayer } from '@/components/app-lock';
import { AppearanceGate } from '@/components/appearance-gate';
import { ErrorFallback, ScreenErrorFallback } from '@/components/error-fallback';
import { SnackbarHost } from '@/components/ui/snackbar';
import { Colors } from '@/constants/theme';
import { useAppSettings } from '@/hooks/use-app-settings';
import { useAppUsage } from '@/hooks/use-app-usage';
import { useDatabaseReady } from '@/hooks/use-database-ready';
import { useHomeLayout } from '@/hooks/use-home-layout';
import { useThemeName } from '@/hooks/use-theme';
import { queryClient } from '@/lib/query-client';
import { hiveModules } from '@/modules/registry';
import { StartupSync } from '@/modules/startup-sync';
import { customizeOptions } from '@/screens/customize/customize-options';
import { groupFolderOptions } from '@/screens/group-folder/folder-options';

void SplashScreen.preventAutoHideAsync();

// `anchor` keeps Home under every deep link, so Back, Android's back button and iOS swipe-back
// return to it even after a cold start (review of #42). `screenErrorBoundary` keeps navigator
// chrome mounted when a screen throws; inherited by nested layouts.
export const unstable_settings = { anchor: 'index', screenErrorBoundary: ScreenErrorFallback };

export { ErrorFallback as ErrorBoundary };

export default function RootLayout() {
  // Every module's tables are migrated (then foreign keys switched on) before any screen renders.
  const { success, error } = useDatabaseReady();

  useEffect(() => {
    // On success `AppearanceGate` hides the splash once the saved appearance is applied.
    if (error) void SplashScreen.hideAsync();
  }, [error]);

  if (error) throw error;
  if (!success) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        <Launch />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Keeps the splash until Home has its arrangement too, so the first frame anyone sees is a
 * finished Home. A failed read counts as an answer: Home then shows its own error.
 */
function Launch() {
  const layout = useHomeLayout();
  const usage = useAppUsage();

  return (
    <AppearanceGate ready={!layout.isPending && !usage.isPending}>
      <Shell />
    </AppearanceGate>
  );
}

/** Which app a route belongs to: its first folder ("money/entry", "wallet/card/[id]"). */
const appOf = (path: string | undefined) =>
  hiveModules.find((module) => module.id === path?.split('/')[0]);

/** Mounted with the saved appearance already applied, so the first navigator theme is the right one. */
function Shell() {
  const scheme = useThemeName();
  const lockedApps = useAppSettings().data?.lockedApps ?? [];
  const isLocked = (path: string | undefined) => {
    const app = appOf(path);
    return app?.lockable === true && lockedApps.includes(app.id);
  };
  const front = useSegments()[0];

  return (
    <ThemeProvider value={navigationTheme[scheme]}>
      {/* What the apps do without being opened: reminders, recurring entries, waiting receipts. */}
      <StartupSync />
      <AppIconSync />
      <Stack
        screenLayout={({ route, children }) => (
          <AppLockGate guarded={isLocked(route.name)}>{children}</AppLockGate>
        )}>
        {/* Presentation is navigator-level, so it lives here (agent-rules/02 §5). */}
        <Stack.Screen name="group/[id]" options={groupFolderOptions(scheme)} />
        <Stack.Screen name="customize" options={customizeOptions(scheme)} />
      </Stack>
      <SnackbarHost />
      <AppLockLayer
        title={isLocked(front) ? (appOf(front)?.title ?? null) : null}
        onHome={() => router.dismissTo('/')}
      />
      {/* Follows the in-app appearance, not the system one. */}
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
    </ThemeProvider>
  );
}

// Navigator chrome (headers, screen background) from the same tokens as the screens.
const navigationTheme = {
  light: navigationThemeFrom(DefaultTheme, Colors.light),
  dark: navigationThemeFrom(DarkTheme, Colors.dark),
};

function navigationThemeFrom(base: typeof DefaultTheme, colors: (typeof Colors)['light' | 'dark']) {
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.accentText,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.separator,
      notification: colors.danger,
    },
  };
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
