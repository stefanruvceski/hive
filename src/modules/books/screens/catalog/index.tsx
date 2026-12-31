import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/ui/empty-state';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { OverflowMenu } from '@/components/ui/overflow-menu';
import { SearchField } from '@/components/ui/search-field';
import { showSnackbar } from '@/components/ui/snackbar';
import { TextButton } from '@/components/ui/text-button';
import { Spacing } from '@/constants/theme';
import { goBack } from '@/utils/navigation';

import { BookList } from '../../components/book-list';
import { BookRow } from '../../components/book-row';
import { MoreFooter, moreOf } from '../../components/more-footer';
import { TakeButton } from '../../components/take-button';
import { placeAt, rememberPlace } from '../../data/catalog-places';
import {
  catalogProblemText,
  downloadHeaders,
  isCatalogError,
  useCatalogPage,
  useCatalogs,
  useCatalogSearch,
  useDeleteCatalog,
} from '../../data/catalog-queries';
import { formatNames } from '../../domain/formats';
import type { CatalogEntry } from '../../domain/opds';

const problemOf = (error: unknown) =>
  isCatalogError(error) ? catalogProblemText[error.problem] : 'Something went wrong. Try again.';

function openAt(catalog: string, url: string, title: string) {
  const at = rememberPlace({ catalog, url, title });
  router.push({ pathname: '/books/catalog/[id]', params: { id: catalog, at } });
}

/** One page of a catalog: shelves to open and books to take. */
export function BooksCatalog({ id, at }: { id: string; at?: string }) {
  const place = placeAt(at, id);
  const catalogs = useCatalogs();
  const page = useCatalogPage(id, place?.url ?? null);
  const catalog = catalogs.data?.find((one) => one.id === id);
  const first = page.data?.pages[0];
  const title = place?.title ?? catalog?.title ?? 'Catalog';
  return (
    <ModuleScreen
      id="books-catalog"
      title={title}
      scrolls={false}
      trailing={catalog && !place ? <Menu id={id} title={title} /> : undefined}>
      {page.data ? (
        <BookList
          // A catalog may list a book on two pages.
          data={unique(page.data.pages.flatMap(({ entries }) => entries))}
          renderItem={({ item }) => <Entry catalog={id} entry={item} />}
          header={first?.search ? <Search id={id} search={first.search} /> : undefined}
          empty={
            <EmptyState
              title="Nothing here"
              description="Only books that are free to take are listed."
              testID="books-catalog-empty"
            />
          }
          footer={<MoreFooter pages={page} testID="books-catalog-more" />}
          onEnd={moreOf(page)}
          testID="books-catalog-list"
        />
      ) : page.isError ? (
        <EmptyState
          title="The catalog did not open"
          description={problemOf(page.error)}
          action={
            <TextButton
              label="Try again"
              onPress={() => void page.refetch()}
              testID="books-catalog-again"
            />
          }
          testID="books-catalog-error"
        />
      ) : (
        <LoadingState testID="books-catalog-loading" />
      )}
    </ModuleScreen>
  );
}

const unique = (entries: CatalogEntry[]) => [
  ...new Map(entries.map((entry) => [entry.id, entry])).values(),
];

function Entry({ catalog, entry }: { catalog: string; entry: CatalogEntry }) {
  const { id, title, author, cover, opens, files } = entry;
  const [best] = files;
  return (
    <BookRow
      id={id}
      title={title}
      lines={[author, best ? formatNames[best.format] : null]}
      cover={cover}
      onPress={opens ? () => openAt(catalog, opens, title) : undefined}
      trailing={
        best ? (
          <TakeButton
            title={title}
            find={async () => ({
              from: 'catalog',
              title,
              author,
              file: best,
              headers: await downloadHeaders(catalog, best.url),
            })}
            testID={`books-catalog-add-${id}`}
          />
        ) : undefined
      }
      testID={`books-catalog-entry-${id}`}
    />
  );
}

type SearchProps = {
  id: string;
  search: Parameters<ReturnType<typeof useCatalogSearch>['mutate']>[0]['search'];
};

function Search({ id, search }: SearchProps) {
  const find = useCatalogSearch(id);
  const [words, setWords] = useState('');
  const wanted = words.trim();
  const run = () =>
    find.mutate(
      { words: wanted, search },
      {
        onSuccess: (url) => openAt(id, url, `“${wanted}”`),
        onError: (error) => showSnackbar({ message: problemOf(error), tone: 'error' }),
      },
    );
  return (
    <View style={styles.search}>
      <SearchField
        label="Search this catalog"
        placeholder="Title or author"
        value={words}
        onChangeText={setWords}
        testID="books-catalog-search"
      />
      {wanted ? (
        <TextButton
          label={`Search for “${wanted}”`}
          align="start"
          disabled={find.isPending}
          onPress={run}
          testID="books-catalog-find"
        />
      ) : null}
    </View>
  );
}

function Menu({ id, title }: { id: string; title: string }) {
  const remove = useDeleteCatalog();
  const confirm = () =>
    Alert.alert(`Remove ${title}?`, 'Books you took from it stay on your shelf.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          remove.mutate(id, {
            onSuccess: () => goBack(),
            onError: () =>
              showSnackbar({ message: 'Could not remove it. Try again.', tone: 'error' }),
          }),
      },
    ]);
  return (
    <OverflowMenu
      label="More actions"
      items={[
        {
          label: 'Remove catalog',
          icon: { ios: 'trash', android: 'delete', web: 'delete' },
          destructive: true,
          onPress: confirm,
          testID: 'books-catalog-remove',
        },
      ]}
      testID="books-catalog-menu"
    />
  );
}

const styles = StyleSheet.create({
  search: { gap: Spacing.one, paddingBottom: Spacing.two },
});
