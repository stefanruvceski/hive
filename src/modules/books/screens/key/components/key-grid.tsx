import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { cellLook } from './cell-look';
import { type Cell, KEY_GRID } from '../../../domain/key';

type Props = {
  photos: readonly string[];
  cells: readonly Cell[];
  /** Which photos show whose they are. */
  open: readonly boolean[];
  /** Without it the game is over: the photos are seen again, each with its team's name on its foot. */
  onPress?: (index: number) => void;
};

const rows = Array.from({ length: KEY_GRID.rows }, (_, row) => row);
const columns = Array.from({ length: KEY_GRID.columns }, (_, column) => column);

/** What a screen reader says for a photo: where it is, and whose once it is open. */
export const photoName = (index: number, cell: Cell | null): string => {
  const place = `Row ${Math.floor(index / KEY_GRID.columns) + 1}, photo ${(index % KEY_GRID.columns) + 1}`;
  return cell ? `${place}, ${cellLook[cell].word}` : place;
};

/**
 * The photos of a game, 4 across and 5 down, under the thick bar that the key on the reader has too: the
 * captains sit opposite and line the two up by it.
 */
export function KeyGrid({ photos, cells, open, onPress }: Props) {
  const theme = useTheme();
  return (
    <View style={styles.grid} testID="books-key-grid">
      <View
        aria-hidden
        style={[styles.bar, { backgroundColor: theme.text }]}
        testID="books-key-bar"
      />
      {rows.map((row) => (
        <View key={row} style={styles.row}>
          {columns.map((column) => {
            const index = row * KEY_GRID.columns + column;
            const cell = open[index] ? (cells[index] ?? null) : null;
            const look = cell ? cellLook[cell] : null;
            return (
              <Pressable
                key={column}
                role={onPress ? 'button' : 'img'}
                aria-label={photoName(index, cell)}
                disabled={!onPress}
                onPress={() => onPress?.(index)}
                testID={`books-key-photo-${index}`}
                style={[styles.photo, { backgroundColor: theme.segmentTrack }]}>
                <Image
                  source={{ uri: photos[index] }}
                  contentFit="cover"
                  aria-hidden
                  style={styles.fill}
                  testID={`books-key-picture-${index}`}
                />
                {look ? (
                  <View
                    style={[
                      onPress ? [styles.fill, styles.cover] : styles.foot,
                      { backgroundColor: theme[look.color] },
                    ]}
                    testID={`books-key-open-${index}`}>
                    <ThemedText
                      type={onPress ? 'headline' : 'pill'}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      themeColor={look.ink}>
                      {look.word}
                    </ThemedText>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flex: 1, gap: Spacing.one },
  bar: { height: Layout.books.key.bar, borderRadius: Layout.books.key.radius },
  row: { flex: 1, flexDirection: 'row', gap: Spacing.one },
  photo: { flex: 1, borderRadius: Layout.books.key.radius, overflow: 'hidden' },
  fill: StyleSheet.absoluteFill,
  cover: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.half,
    opacity: Layout.books.key.cover,
  },
  foot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    padding: Spacing.half,
  },
});
