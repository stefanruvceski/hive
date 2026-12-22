import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormError } from '@/components/ui/form-error';
import { KeyboardAvoider } from '@/components/ui/keyboard-avoider';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { goBack } from '@/utils/navigation';

export type ModuleScreenProps = {
  /** Prefix of the test ids: `<id>-screen`, `<id>-back`, `<id>-title`. */
  id: string;
  title: string;
  trailing?: ReactNode;
  /** False when the body is a list that scrolls (and virtualizes) itself, e.g. `WalletList`. */
  scrolls?: boolean;
  /**
   * Why the last save did not go through: right under the header, always in sight and read out
   * (`<id>-error`).
   */
  error?: string | null;
  children: ReactNode;
};

/**
 * The frame every module detail screen shares (Money, Split, Wallet): wallpaper, safe areas,
 * keyboard avoidance, the header with Back, and a scrolling body.
 */
export function ModuleScreen({
  id,
  title,
  trailing,
  scrolls = true,
  error,
  children,
}: ModuleScreenProps) {
  const insets = useSafeAreaInsets();
  return (
    <Wallpaper style={styles.container} testID={`${id}-screen`}>
      <SafeAreaView edges={['top', 'right', 'left']} style={styles.container}>
        <KeyboardAvoider>
          <View style={styles.width}>
            <ScreenHeader
              title={title}
              onBack={() => goBack()}
              backTestID={`${id}-back`}
              titleTestID={`${id}-title`}
              trailing={trailing}
            />
            {error ? (
              <View style={styles.error}>
                <FormError message={error} testID={`${id}-error`} />
              </View>
            ) : null}
          </View>
          {scrolls ? (
            <ScrollView
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[
                styles.width,
                styles.content,
                { paddingBottom: insets.bottom + Spacing.five },
              ]}
              testID={`${id}-content`}>
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </KeyboardAvoider>
      </SafeAreaView>
    </Wallpaper>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  width: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  content: { gap: Layout.sectionGap },
  // The header already leaves a section's gap above it.
  error: { paddingBottom: Layout.sectionGap },
});
