import type { ReactElement } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';

export { ModuleScreen as WalletScreen } from '@/components/ui/module-screen';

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
  width: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  listHeader: { gap: Layout.sectionGap, marginBottom: Spacing.two },
  separator: { height: Spacing.two },
});
