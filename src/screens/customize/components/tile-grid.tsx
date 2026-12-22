import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Layout, MaxContentWidth } from '@/constants/theme';
import { tileColumns } from '@/utils/grid';

type Props = {
  /** The section's own border, which takes its width from the tiles (Hidden is dashed). */
  border?: number;
  testID?: string;
  children: ReactNode;
};

/**
 * Four card icons across a Customize section (Customize.dc.html), fewer on a narrow window; the
 * columns spread to the section's edges and a short row stays on the left.
 */
export function TileGrid({ border = 0, testID, children }: Props) {
  const { width } = useWindowDimensions();
  const { gap: columnGap } = tileColumns({
    width:
      Math.min(width, MaxContentWidth) -
      2 * (Layout.screenMargin + Layout.customize.section.paddingHorizontal + border),
    tile: Layout.icon.card.size,
    minGap: Layout.cardPadding,
    max: 4,
  });

  return (
    <View style={[styles.grid, { columnGap }]} testID={testID}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: Layout.cardPadding,
  },
});
