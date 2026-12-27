import type { ReactNode } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GlassSurface } from '@/components/ui/glass-surface';
import { KeyboardAvoider } from '@/components/ui/keyboard-avoider';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Prefix of the test ids: `<id>-sheet` and `<id>-backdrop`. */
  id: string;
  children: ReactNode;
};

/** A small form over the list: slides up from the bottom, stays above the keyboard, scrolls if it must. */
export function BottomSheet({ visible, onClose, id, children }: Props) {
  const theme = useTheme();
  const { height } = useWindowDimensions();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}>
      <KeyboardAvoider>
        {/* The backdrop is the screen's own background, dimmed: no color literal. */}
        <Pressable
          role="button"
          aria-label="Close"
          onPress={onClose}
          testID={`${id}-backdrop`}
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.background, opacity: 0.6 }]}
        />
        {/* Above the Android navigation bar and the iOS home indicator. */}
        <SafeAreaView edges={['bottom']} style={styles.bottom} pointerEvents="box-none">
          <GlassSurface
            kind="glass"
            radius={Layout.radius.sheet}
            style={[
              styles.sheet,
              { maxHeight: height * 0.85 },
              // No blur here on Android: without this the screen's text shows through the sheet's.
              Platform.OS === 'android' && { backgroundColor: theme.background },
            ]}
            testID={`${id}-sheet`}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.content}
              alwaysBounceVertical={false}>
              {children}
            </ScrollView>
          </GlassSurface>
        </SafeAreaView>
      </KeyboardAvoider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bottom: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: MaxContentWidth,
    // Taller than what the keyboard leaves: it scrolls, instead of its first field going off the top.
    flexShrink: 1,
    alignSelf: 'center',
    marginBottom: Spacing.two,
    overflow: 'hidden',
  },
  content: { padding: Spacing.four, gap: Spacing.three },
});
