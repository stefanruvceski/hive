import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Layout } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const sizes = { row: Layout.books.cover, large: Layout.books.largeCover } as const;
const book: IconName = { ios: 'book.closed', android: 'menu_book', web: 'menu_book' };
const picture: IconName = { ios: 'photo', android: 'image', web: 'image' };

type Props = {
  uri: string | null;
  /** Of the item it belongs to: rows of a list are used again. */
  id: string;
  kind?: 'book' | 'picture';
  size?: keyof typeof sizes;
};

/** A book's cover, or a plain tile when it has none. Decorative: the title stands beside it. */
export function Cover({ uri, id, kind = 'book', size = 'row' }: Props) {
  const theme = useTheme();
  const { width, height, radius } = sizes[size];
  return (
    <View
      aria-hidden
      style={[
        styles.frame,
        { width, height, borderRadius: radius, backgroundColor: theme.control },
      ]}>
      {uri ? (
        <Image
          source={{ uri }}
          recyclingKey={id}
          contentFit="cover"
          style={StyleSheet.absoluteFill}
          testID={`books-cover-${id}`}
        />
      ) : (
        <Icon
          name={kind === 'picture' ? picture : book}
          size={Layout.control.glyph}
          tintColor={theme.textSecondary}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
