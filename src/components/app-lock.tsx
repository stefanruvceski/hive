import { type ReactNode, useEffect, useState } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Icon } from '@/components/ui/icon';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';
import { unlock, useAppLock } from '@/hooks/use-app-lock';
import { useTheme } from '@/hooks/use-theme';

/**
 * Around every screen of a locked app: nothing of it is drawn, or read from the database, until
 * the first unlock. After that it stays mounted (a half-filled form survives), and `AppLockLayer`
 * covers it when the lock is back.
 */
export function AppLockGate({ guarded, children }: { guarded: boolean; children: ReactNode }) {
  const { locked } = useAppLock();
  const [opened, setOpened] = useState(false);
  const shows = !guarded || !locked;
  if (shows && !opened) setOpened(true);

  return opened || shows ? children : <ThemedView style={styles.fill} />;
}

type LayerProps = {
  /** The locked app in front; null when the screen in front is not one. */
  title: string | null;
  onHome: () => void;
};

/** The lock screen, over everything else; also what the app switcher shows of a locked app. */
export function AppLockLayer({ title, onHome }: LayerProps) {
  const { locked, covered } = useAppLock();
  if (title === null) return null;

  // Over native modals too: a scanner or a menu left open must not show through. On Android a new
  // `Modal` window is the topmost one; there the switcher takes its picture before JS can cover it.
  if (Platform.OS === 'ios') {
    if (!locked && !covered) return null;
    return (
      <FullWindowOverlay>
        {locked ? <LockScreen title={title} onHome={onHome} /> : <ThemedView style={styles.fill} />}
      </FullWindowOverlay>
    );
  }
  return (
    <Modal
      visible={locked}
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onHome}>
      <LockScreen title={title} onHome={onHome} />
    </Modal>
  );
}

function LockScreen({ title, onHome }: { title: string; onHome: () => void }) {
  const theme = useTheme();
  const reason = `Unlock ${title}`;

  // Asks at once; after a cancel the button asks again.
  useEffect(() => void unlock(reason), [reason]);

  return (
    <ThemedView
      style={[StyleSheet.absoluteFill, styles.screen]}
      accessibilityViewIsModal
      testID="app-lock">
      <Icon
        name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }}
        size={Layout.home.lockGlyph}
        tintColor={theme.accentText}
      />
      <ThemedText type="stateTitle" role="heading" style={styles.center} testID="app-lock-title">
        {`${title} is locked`}
      </ThemedText>
      <View style={styles.actions}>
        <PrimaryButton
          label="Unlock"
          onPress={() => void unlock(reason)}
          testID="app-lock-unlock"
        />
        <TextButton label="Go to Home" align="center" onPress={onHome} testID="app-lock-home" />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  screen: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  center: {
    textAlign: 'center',
  },
  actions: {
    gap: Spacing.two,
  },
});
