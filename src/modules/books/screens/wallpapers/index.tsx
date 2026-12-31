import { Image } from 'expo-image';
import { FlatList, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { pressFade } from '@/components/ui/press-feedback';
import { QueryGate } from '@/components/ui/query-gate';
import { showSnackbar } from '@/components/ui/snackbar';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { MoreFooter, moreOf } from '../../components/more-footer';
import { useStorePictures, useTake } from '../../data/store-queries';
import type { StorePicture } from '../../domain/boox';
import { booksErrorText } from '../../domain/errors';
import { uniqueById } from '../../domain/shelf';

/** BOOX's own wallpapers. A tap puts one on the shelf, and from there it goes to the reader. */
export function BooksWallpapers() {
  const insets = useSafeAreaInsets();
  const pictures = useStorePictures();
  return (
    <ModuleScreen id="books-wallpapers" title="Wallpapers" scrolls={false}>
      <QueryGate queries={[pictures]} id="books-wallpapers">
        <FlatList
          data={uniqueById(pictures.data?.pages.flatMap(({ items }) => items) ?? [])}
          keyExtractor={keyExtractor}
          renderItem={renderPicture}
          numColumns={Layout.books.wallpaper.columns}
          columnWrapperStyle={styles.columns}
          initialNumToRender={6}
          windowSize={5}
          onEndReached={moreOf(pictures)}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.five }]}
          ListHeaderComponent={
            <ThemedText type="footnote">
              Tap a picture to put it on your shelf. Your own pictures go there with “Add books or
              pictures”.
            </ThemedText>
          }
          ListEmptyComponent={<EmptyState title="No wallpapers" testID="books-wallpapers-empty" />}
          ListFooterComponent={<MoreFooter pages={pictures} testID="books-wallpapers-more" />}
          testID="books-wallpapers-list"
        />
      </QueryGate>
    </ModuleScreen>
  );
}

const keyExtractor = ({ id }: StorePicture) => id;
const renderPicture = ({ item }: { item: StorePicture }) => <Wallpaper picture={item} />;

function Wallpaper({ picture }: { picture: StorePicture }) {
  const theme = useTheme();
  const take = useTake();
  const { id, title, url, preview } = picture;
  const add = () =>
    take.mutate(
      { from: 'wallpapers', url, title, author: '' },
      {
        onSuccess: () => showSnackbar({ message: `${title} is on your shelf.` }),
        onError: (error) => showSnackbar({ message: booksErrorText(error), tone: 'error' }),
      },
    );
  return (
    <Pressable
      role="button"
      aria-label={`Add ${title} to your shelf`}
      aria-busy={take.isPending}
      disabled={take.isPending || take.isSuccess}
      onPress={add}
      testID={`books-wallpaper-${id}`}
      style={({ pressed }) => [styles.cell, pressFade(pressed)]}>
      <Image
        source={{ uri: preview }}
        recyclingKey={id}
        contentFit="cover"
        transition={{ duration: 200, skipOnCacheHit: 'all' }}
        aria-hidden
        style={[styles.picture, { backgroundColor: theme.control }]}
      />
      <ThemedText type="footnote">
        {take.isPending ? 'Adding…' : take.isSuccess ? 'On your shelf' : title}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    gap: Spacing.three,
  },
  columns: { gap: Spacing.three },
  // Half of the row at most, so a single last one is not twice as wide.
  cell: { flex: 1, maxWidth: '50%', gap: Spacing.one },
  picture: {
    width: '100%',
    aspectRatio: Layout.books.wallpaper.aspectRatio,
    borderRadius: Layout.books.wallpaper.radius,
  },
});
