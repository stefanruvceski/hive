import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/ui/empty-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout } from '@/constants/theme';
import { goBack } from '@/utils/navigation';

/** A link to a screen that Hive does not have (an old shortcut, a mistyped address). */
export function NotFound() {
  return (
    <Wallpaper style={styles.fill} testID="not-found">
      <SafeAreaView style={[styles.fill, styles.padded]}>
        <ScreenHeader
          title="Page not found"
          onBack={() => goBack()}
          backTestID="not-found-back"
          titleTestID="not-found-title"
        />
        <EmptyState
          title="This screen does not exist"
          description="The link may be old or incomplete."
          action={
            <PrimaryButton
              label="Go to Home"
              // Not a push: Back must not return here.
              onPress={() => router.replace('/')}
              testID="not-found-home"
            />
          }
          testID="not-found-state"
        />
      </SafeAreaView>
    </Wallpaper>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  padded: {
    paddingHorizontal: Layout.screenMargin,
  },
});
