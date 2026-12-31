import { router } from 'expo-router';
import { type ReactElement, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Chips, Group, LinkRow } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';
import { SearchField } from '@/components/ui/search-field';
import { Spacing } from '@/constants/theme';
import { formatBytes } from '@/utils/bytes';
import { countLabel } from '@/utils/plural';

import { BookList } from '../../components/book-list';
import { BookRow } from '../../components/book-row';
import { MoreFooter, moreOf } from '../../components/more-footer';
import { TakeButton } from '../../components/take-button';
import { useSettled } from '../../components/use-settled';
import { type StoreSearch, useStoreBooks, useStoreCategories } from '../../data/store-queries';
import type { StoreBook, StoreCategory } from '../../domain/boox';

const SHORTEST = 2;

/** The Picco Bookstore: free, out-of-copyright books. Its shelves, or what a search finds. */
export function BooksStore({ category }: { category?: number }) {
  const categories = useStoreCategories();
  const [search, setSearch] = useState('');
  const words = useSettled(search.trim());
  const isSearching = words.length >= SHORTEST;
  // The two top ones (Fiction, Non-fiction) only hold the shelves.
  const shelves = categories.data?.flatMap(({ children }) => children) ?? [];
  const shelf = shelves.find(({ id }) => id === category);
  const field = (
    <SearchField
      label="Search the Picco Bookstore"
      placeholder="Title or author"
      value={search}
      onChangeText={setSearch}
      testID="books-store-search"
    />
  );
  return (
    <ModuleScreen id="books-store" title={shelf?.name ?? 'Picco Bookstore'} scrolls={false}>
      {isSearching ? (
        <Books key={words} search={{ words }} header={field} />
      ) : (
        <QueryGate queries={[categories]} id="books-store">
          {shelf ? (
            <Shelf shelf={shelf} field={field} />
          ) : (
            <Shelves shelves={shelves} field={field} />
          )}
        </QueryGate>
      )}
    </ModuleScreen>
  );
}

function Shelves({ shelves, field }: { shelves: StoreCategory[]; field: ReactElement }) {
  return (
    <BookList
      data={shelves.map((shelf) => ({ ...shelf, id: String(shelf.id) }))}
      renderItem={({ item: { id, name, books } }) => (
        <Group>
          <LinkRow
            title={name}
            value={books === null ? undefined : countLabel(books, 'book')}
            onPress={() =>
              router.push({ pathname: '/books/store/[category]', params: { category: id } })
            }
            testID={`books-store-shelf-${id}`}
          />
        </Group>
      )}
      header={
        <View style={styles.header}>
          {field}
          <ThemedText type="footnote">
            Free books, most of them in English. No account needed.
          </ThemedText>
        </View>
      }
      empty={<EmptyState title="The store is empty" testID="books-store-empty" />}
      testID="books-store-shelves"
    />
  );
}

/** One shelf, with its parts as chips; all of it at first. */
function Shelf({ shelf, field }: { shelf: StoreCategory; field: ReactElement }) {
  const [part, setPart] = useState(String(shelf.id));
  const parts = [shelf, ...shelf.children].map(({ id, name }) => ({
    value: String(id),
    label: id === shelf.id ? 'All' : name,
  }));
  return (
    <Books
      key={part}
      search={{ category: Number(part) }}
      header={
        <View style={styles.header}>
          {field}
          <Chips
            options={parts}
            value={part}
            onChange={setPart}
            idPrefix="books-store-part"
            label="Part of the shelf"
          />
        </View>
      }
    />
  );
}

function Books({ search, header }: { search: StoreSearch; header: ReactElement }) {
  const books = useStoreBooks(search);
  return (
    <>
      {books.data ? null : <View style={styles.above}>{header}</View>}
      <QueryGate queries={[books]} id="books-store-books">
        <BookList
          data={books.data?.pages.flatMap(({ items }) => items)}
          renderItem={renderBook}
          header={header}
          empty={<EmptyState title="Nothing found" testID="books-store-none" />}
          footer={<MoreFooter pages={books} testID="books-store-more" />}
          onEnd={moreOf(books)}
          testID="books-store-list"
        />
      </QueryGate>
    </>
  );
}

const renderBook = ({ item }: { item: StoreBook }) => (
  <BookRow
    id={item.id}
    title={item.title}
    lines={[item.author, item.size === null ? null : formatBytes(item.size)]}
    cover={item.cover}
    trailing={
      <TakeButton
        title={item.title}
        find={() => ({ from: 'store', id: item.id, title: item.title, author: item.author })}
        testID={`books-store-add-${item.id}`}
      />
    }
    testID={`books-store-book-${item.id}`}
  />
);

const styles = StyleSheet.create({
  header: { gap: Spacing.two, paddingBottom: Spacing.two },
  above: { paddingHorizontal: Spacing.three },
});
