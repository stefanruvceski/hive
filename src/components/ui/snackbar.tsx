import { useEffect, useSyncExternalStore } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Icon } from '@/components/ui/icon';
import { KeyboardAvoider } from '@/components/ui/keyboard-avoider';
import { TextButton } from '@/components/ui/text-button';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useScreenReader } from '@/hooks/use-screen-reader';
import { useTheme } from '@/hooks/use-theme';
import { announce } from '@/lib/announce';

export type SnackbarOptions = {
  message: string;
  /** With `onAction`: a button beside the message ("Undo", "Try again"). */
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'info' | 'error';
};

/** How long a plain message stays, and one with a button. */
export const snackbarMs = 4000;
export const snackbarActionMs = 6000;

type Shown = SnackbarOptions & { id: number };

// Kept outside React so any mutation callback can report without a provider or a hook.
let current: Shown | null = null;
let lastId = 0;
const listeners = new Set<() => void>();

function set(next: Shown | null) {
  current = next;
  for (const listener of listeners) listener();
}

/** Shows a short message at the bottom of the app, replacing the one that is up. */
export function showSnackbar(options: SnackbarOptions): void {
  lastId += 1;
  set({ ...options, id: lastId });
}

/** Takes the message away (tests; a screen that no longer needs it). */
export function hideSnackbar(): void {
  set(null);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const read = () => current;

/** Draws the message `showSnackbar` asked for. Mounted once, in the root layout. */
export function SnackbarHost() {
  const shown = useSyncExternalStore(subscribe, read, read);
  if (!shown) return null;
  const bar = <Snackbar key={shown.id} shown={shown} />;
  // Customize and the group folder are native modals on iOS, which would cover the message.
  return Platform.OS === 'ios' ? (
    <FullWindowOverlay unstable_accessibilityContainerViewIsModal={false}>{bar}</FullWindowOverlay>
  ) : (
    bar
  );
}

function Snackbar({ shown }: { shown: Shown }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const screenReader = useScreenReader();
  const { id, message, actionLabel, onAction, tone = 'info' } = shown;
  const hasAction = actionLabel !== undefined && onAction !== undefined;
  // With a screen reader on, a button needs more time than any timer gives.
  const stays = hasAction && screenReader;

  // Only this message: another one may have taken its place.
  const close = () => {
    if (current?.id === id) hideSnackbar();
  };

  useEffect(() => announce(message), [message]);
  useEffect(() => {
    if (stays) return;
    const timer = setTimeout(
      () => {
        if (current?.id === id) hideSnackbar();
      },
      hasAction ? snackbarActionMs : snackbarMs,
    );
    return () => clearTimeout(timer);
  }, [id, hasAction, stays]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <KeyboardAvoider>
        <View
          style={[styles.wrap, { paddingBottom: insets.bottom + Spacing.three }]}
          pointerEvents="box-none">
          <GlassSurface
            kind="bar"
            radius={Layout.radius.row}
            style={[styles.bar, { backgroundColor: theme.background }]}
            testID="snackbar">
            {tone === 'error' ? (
              <Icon
                name={{ ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' }}
                size={Layout.control.glyph}
                tintColor={theme.danger}
              />
            ) : null}
            <ThemedText type="hint" themeColor="text" role="alert" style={styles.message}>
              {message}
            </ThemedText>
            {hasAction ? (
              <TextButton
                label={actionLabel}
                onPress={() => {
                  close();
                  onAction();
                }}
                testID="snackbar-action"
              />
            ) : null}
            {stays ? (
              <TextButton label="Dismiss" onPress={close} testID="snackbar-dismiss" />
            ) : null}
          </GlassSurface>
        </View>
      </KeyboardAvoider>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: 'flex-end',
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
  },
  bar: {
    minHeight: Layout.minTouchAndroid,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingLeft: Layout.listRow.paddingHorizontal,
  },
  message: { flex: 1, paddingVertical: Spacing.two },
});
