import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { Chips } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { OverflowMenu, type OverflowMenuItem } from '@/components/ui/overflow-menu';
import { PrimaryButton } from '@/components/ui/primary-button';
import { QueryGate } from '@/components/ui/query-gate';
import { SearchField } from '@/components/ui/search-field';
import { Spacing } from '@/constants/theme';

import { useAddBooks } from './use-add-books';
import { BookList } from '../../components/book-list';
import { BookRow } from '../../components/book-row';
import { type BookItem, useShelf } from '../../data/shelf-queries';
import { formatNames, isFormat } from '../../domain/formats';
import {
  filterNames,
  onShelf,
  type ShelfFilter,
  shelfFilters,
  stateNames,
} from '../../domain/shelf';

const filters = shelfFilters.map((value) => ({ value, label: filterNames[value] }));

/** The entry screen: everything on the shelf, and the way to everything the reader can show. */
export function BooksHome() {
  const shelf = useShelf();
  const { add, isAdding } = useAddBooks();
  const [filter, setFilter] = useState<ShelfFilter>('all');
  const [search, setSearch] = useState('');
  const words = useDeferredValue(search);
  const items = shelf.data ?? [];
  return (
    <ModuleScreen
      id="books"
      title="Picco"
      scrolls={false}
      trailing={<OverflowMenu label="More for the Picco" items={menu} testID="books-menu" />}>
      <QueryGate queries={[shelf]} id="books">
        <BookList
          data={onShelf(items, filter, words)}
          renderItem={renderItem}
          header={
            <View style={styles.header}>
              <PrimaryButton
                label={isAdding ? 'Adding…' : 'Add books or pictures'}
                onPress={add}
                disabled={isAdding}
                testID="books-add"
              />
              {items.length > 0 ? (
                <>
                  <SearchField
                    label="Search your shelf"
                    placeholder="Title or author"
                    value={search}
                    onChangeText={setSearch}
                    testID="books-search"
                  />
                  <Chips
                    options={filters}
                    value={filter}
                    onChange={setFilter}
                    idPrefix="books-filter"
                    label="Show"
                  />
                </>
              ) : null}
            </View>
          }
          empty={
            items.length === 0 ? (
              <EmptyState
                title="Your shelf is empty"
                description="Add books you downloaded, share them to Hive from another app, or take one from the Picco Bookstore in the menu above."
                testID="books-empty"
              />
            ) : (
              <EmptyState title="Nothing found" testID="books-none" />
            )
          }
          testID="books-list"
        />
      </QueryGate>
    </ModuleScreen>
  );
}

const renderItem = ({ item }: { item: BookItem }) => (
  <BookRow
    id={item.id}
    title={item.title}
    lines={[item.author, aboutLine(item)]}
    cover={item.coverUri}
    kind={item.kind}
    onPress={() => router.push({ pathname: '/books/item/[id]', params: { id: item.id } })}
    testID={`books-item-${item.id}`}
  />
);

function aboutLine({ kind, state, format, hasFile }: BookItem): string {
  const name = isFormat(format) ? formatNames[format] : format;
  if (!hasFile) return 'The file is not on this phone';
  return kind === 'picture' ? name : `${stateNames[state]} · ${name}`;
}

const menu: OverflowMenuItem[] = [
  {
    label: 'Picco Bookstore',
    icon: { ios: 'books.vertical', android: 'local_library', web: 'local_library' },
    onPress: () => router.push('/books/store'),
    testID: 'books-to-store',
  },
  {
    label: 'Wallpapers',
    icon: { ios: 'photo.on.rectangle', android: 'wallpaper', web: 'wallpaper' },
    onPress: () => router.push('/books/wallpapers'),
    testID: 'books-to-wallpapers',
  },
  {
    label: 'Ghost photo',
    icon: { ios: 'theatermasks', android: 'theater_comedy', web: 'theater_comedy' },
    onPress: () => router.push('/books/ghost'),
    testID: 'books-to-ghost',
  },
  {
    label: 'Murder mystery',
    icon: { ios: 'magnifyingglass', android: 'search', web: 'search' },
    onPress: () => router.push('/books/mystery'),
    testID: 'books-to-mystery',
  },
  {
    label: 'Photo booth',
    icon: { ios: 'camera', android: 'photo_camera', web: 'photo_camera' },
    onPress: () => router.push('/books/booth'),
    testID: 'books-to-booth',
  },
  {
    label: 'The Key',
    icon: { ios: 'key', android: 'key', web: 'key' },
    onPress: () => router.push('/books/key'),
    testID: 'books-to-key',
  },
  {
    label: 'Bomb squad',
    icon: { ios: 'timer', android: 'timer', web: 'timer' },
    onPress: () => router.push('/books/bomb'),
    testID: 'books-to-bomb',
  },
  {
    label: 'Pocket trainer',
    icon: {
      ios: 'figure.strengthtraining.traditional',
      android: 'fitness_center',
      web: 'fitness_center',
    },
    onPress: () => router.push('/health/pocket'),
    testID: 'books-to-trainer',
  },
  {
    label: 'Catalogs',
    icon: { ios: 'server.rack', android: 'dns', web: 'dns' },
    onPress: () => router.push('/books/catalogs'),
    testID: 'books-to-catalogs',
  },
  {
    label: 'Send a web page',
    icon: { ios: 'link', android: 'link', web: 'link' },
    onPress: () => router.push('/books/web'),
    testID: 'books-to-web',
  },
  {
    label: 'To-dos on the Picco',
    icon: { ios: 'checklist', android: 'checklist', web: 'checklist' },
    onPress: () => router.push('/books/todos'),
    testID: 'books-to-todos',
  },
  {
    label: 'Countdowns on the Picco',
    icon: { ios: 'calendar', android: 'event', web: 'event' },
    onPress: () => router.push('/books/countdowns'),
    testID: 'books-to-countdowns',
  },
  {
    label: 'Connect the Picco',
    icon: { ios: 'qrcode.viewfinder', android: 'qr_code_scanner', web: 'qr_code_scanner' },
    onPress: () => router.push('/books/reader'),
    testID: 'books-to-reader',
  },
  {
    label: 'BOOX account',
    icon: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
    onPress: () => router.push('/books/account'),
    testID: 'books-to-account',
  },
];

const styles = StyleSheet.create({
  header: { gap: Spacing.two, paddingBottom: Spacing.two },
});
