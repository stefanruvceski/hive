import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

import { pageMargins, papers } from '../../../domain/papers';
import type { Sheet } from '../../../domain/sheet';

type Size = { width: number; height: number };

/** The paper as large as it fits, with the printer's white border when it has one. */
export function PaperView({
  sheet: { paper, finish, sideways },
  room,
  children,
}: {
  sheet: Sheet;
  room: Size;
  /** Gets the size of what is printed, in points. */
  children: (size: Size) => ReactNode;
}) {
  const theme = useTheme();
  const { size } = papers[paper];
  const margin = pageMargins(paper, finish);
  const [width, height] = sideways ? [size.height, size.width] : [size.width, size.height];
  const [x, y] = sideways ? [margin.y, margin.x] : [margin.x, margin.y];
  const scale = Math.min(room.width / width, room.height / height);
  return (
    <View
      style={[
        styles.paper,
        {
          width: width * scale,
          height: height * scale,
          paddingHorizontal: x * scale,
          paddingVertical: y * scale,
          backgroundColor: theme.photoPaper,
        },
      ]}>
      {children({ width: (width - 2 * x) * scale, height: (height - 2 * y) * scale })}
    </View>
  );
}

const styles = StyleSheet.create({ paper: { alignSelf: 'center' } });
