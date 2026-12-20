import { router } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { KeyboardAvoider } from '@/components/ui/keyboard-avoider';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';

type Props = {
  /** Prefix of the test ids: `<id>-screen`, `<id>-back`, `<id>-title`. */
  id: string;
  title: string;
  trailing?: ReactNode;
  /** False when the body is a `WalletList`, which scrolls (and virtualizes) itself. */
  scrolls?: boolean;
  children: ReactNode;
};

/** The frame every Wallet screen shares: wallpaper, safe areas, header and a scrolling body. */
export function WalletScreen({ id, title, trailing, scrolls = true, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Wallpaper style={styles.container} testID={`${id}-screen`}>
      <SafeAreaView edges={['top', 'right', 'left']} style={styles.container}>
        <KeyboardAvoider>
          <View style={styles.width}>
            <ScreenHeader
              title={title}
              onBack={() => router.back()}
              backTestID={`${id}-back`}
              titleTestID={`${id}-title`}
              trailing={trailing}
            />
          </View>
          {scrolls ? (
            <ScrollView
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

type ListProps<T> = {
  /** Same as the screen's `id`: the list is its `<id>-content`. */
  id: string;
  /** What scrolls above the rows (filters, search, buttons). */
  header: ReactElement;
  data: readonly T[];
  keyExtractor: (item: T) => string;
  renderItem: (item: T) => ReactElement;
};

/**
 * A growing list as the body of a `WalletScreen scrolls={false}`: only the rows on screen are
 * rendered, with the same width, gaps and bottom inset as the scrolling body.
 */
export function WalletList<T>({ id, header, data, keyExtractor, renderItem }: ListProps<T>) {
  const insets = useSafeAreaInsets();
  return (
    <FlatList
      data={data}
      keyExtractor={keyExtractor}
      renderItem={({ item }) => renderItem(item)}
      ListHeaderComponent={header}
      ListHeaderComponentStyle={styles.listHeader}
      ItemSeparatorComponent={Separator}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.width, { paddingBottom: insets.bottom + Spacing.five }]}
      testID={`${id}-content`}
    />
  );
}

function Separator() {
  return <View style={styles.separator} />;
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
  listHeader: { gap: Layout.sectionGap, marginBottom: Spacing.two },
  separator: { height: Spacing.two },
});
