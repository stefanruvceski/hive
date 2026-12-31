import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { Chips, Group, LinkRow } from '@/components/ui/form-fields';
import { ModuleScreen } from '@/components/ui/module-screen';
import { QueryGate } from '@/components/ui/query-gate';
import { SearchField } from '@/components/ui/search-field';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { formatBytes } from '@/utils/bytes';
import { countLabel } from '@/utils/plural';

import { BookList } from '../../components/book-list';
import { BookRow } from '../../components/book-row';
import { MoreFooter, moreOf } from '../../components/more-footer';
import { TakeButton } from '../../components/take-button';
import { useSettled } from '../../components/use-settled';
import { type StoreSearch, useStoreBooks, useStoreCategories } from '../../data/store-queries';
import type { StoreBook, StoreCategory } from '../../domain/boox';
import { uniqueById } from '../../domain/shelf';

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
  return (
    <ModuleScreen id="books-store" title={shelf?.name ?? 'Picco Bookstore'} scrolls={false}>
      {/* Outside the lists: one that is drawn anew with each result would close the keyboard. */}
      <View style={styles.search}>
        <SearchField
          label="Search the Picco Bookstore"
          placeholder="Title or author"
          value={search}
          onChangeText={setSearch}
          testID="books-store-search"
        />
      </View>
      {isSearching ? (
        <Books key={words} search={{ words }} />
      ) : (
        <QueryGate queries={[categories]} id="books-store">
          {shelf ? <Shelf shelf={shelf} /> : <Shelves shelves={shelves} />}
        </QueryGate>
      )}
    </ModuleScreen>
  );
}

function Shelves({ shelves }: { shelves: StoreCategory[] }) {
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
        <ThemedText type="footnote">
          Free books, most of them in English. No account needed.
        </ThemedText>
      }
      empty={<EmptyState title="The store is empty" testID="books-store-empty" />}
      testID="books-store-shelves"
    />
  );
}

/** One shelf, with its parts as chips; all of it at first. */
function Shelf({ shelf }: { shelf: StoreCategory }) {
  const [part, setPart] = useState(String(shelf.id));
  const parts = [shelf, ...shelf.children].map(({ id, name }) => ({
    value: String(id),
    label: id === shelf.id ? 'All' : name,
  }));
  return (
    <>
      <View style={styles.search}>
        <Chips
          options={parts}
          value={part}
          onChange={setPart}
          idPrefix="books-store-part"
          label="Part of the shelf"
        />
      </View>
      <Books key={part} search={{ category: Number(part) }} />
    </>
  );
}

function Books({ search }: { search: StoreSearch }) {
  const books = useStoreBooks(search);
  return (
    <QueryGate queries={[books]} id="books-store-books">
      <BookList
        data={uniqueById(books.data?.pages.flatMap(({ items }) => items) ?? [])}
        renderItem={renderBook}
        empty={<EmptyState title="Nothing found" testID="books-store-none" />}
        footer={<MoreFooter pages={books} testID="books-store-more" />}
        onEnd={moreOf(books)}
        testID="books-store-list"
      />
    </QueryGate>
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
        find={{ from: 'store', id: item.id, title: item.title, author: item.author }}
        testID={`books-store-add-${item.id}`}
      />
    }
    testID={`books-store-book-${item.id}`}
  />
);

const styles = StyleSheet.create({
  search: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
    paddingBottom: Spacing.two,
  },
});
