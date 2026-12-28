import { type ReactElement, type ReactNode, useState } from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import type { SwipeSide } from '@/utils/swipe';

import { PrintRow } from './print-row';
import { useListActions } from './use-list-actions';
import type { ListedPrint } from '../data/queries';

type Props = {
  prints: ListedPrint[] | undefined;
  header?: ReactElement;
  empty: ReactElement;
  /** What stands under a row, e.g. Cancel. */
  under?: (print: ListedPrint) => ReactNode;
  testID: string;
};

/** Prints as rows that open, and are put away or deleted with a swipe. */
export function PrintList({ prints, header, empty, under, testID }: Props) {
  const insets = useSafeAreaInsets();
  const actions = useListActions();
  const [open, setOpen] = useState<{ id: string; side: SwipeSide } | null>(null);
  return (
    <FlatList
      data={prints}
      extraData={open}
      keyExtractor={keyExtractor}
      renderItem={({ item }) => (
        <PrintRow
          print={item}
          open={open?.id === item.id ? open.side : null}
          onOpenChange={(side) => setOpen(side ? { id: item.id, side } : null)}
          onMove={() => (item.archivedAt ? actions.putBack : actions.archive)([item.id])}
          onDelete={() => actions.remove([item.id])}>
          {under?.(item)}
        </PrintRow>
      )}
      contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.five }]}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      testID={testID}
    />
  );
}

const keyExtractor = ({ id }: ListedPrint) => id;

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
