import type { ReactElement } from 'react';
import { FlatList, type ListRenderItem, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';

type Props<T> = {
  data: readonly T[] | undefined;
  renderItem: ListRenderItem<T>;
  header?: ReactElement;
  empty?: ReactElement;
  footer?: ReactElement;
  onEnd?: () => void;
  testID: string;
};

const keyExtractor = ({ id }: { id: string }) => id;

/** The list every screen of Books has: only the rows on screen are drawn. */
export function BookList<T extends { id: string }>({
  data,
  renderItem,
  header,
  empty,
  footer,
  onEnd,
  testID,
}: Props<T>) {
  const insets = useSafeAreaInsets();
  return (
    <FlatList
      data={data}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      initialNumToRender={10}
      windowSize={7}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      onEndReached={onEnd}
      onEndReachedThreshold={0.5}
      contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.five }]}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ListFooterComponent={footer}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    gap: Spacing.two,
  },
});
