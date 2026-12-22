import { router } from 'expo-router';
import { type ReactNode, useDeferredValue, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/primary-button';
import { TextButton } from '@/components/ui/text-button';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useNumberFormat } from '@/hooks/use-number-format';
import { useToday } from '@/hooks/use-today';
import { formatMinor } from '@/utils/amount';

import { DateFilter, type DateRange } from './components/date-filter';
import { SearchResult } from './components/search-result';
import { shareCsv } from '../../data/csv-file';
import { type Entry, type Item, useCategories, useEntries, useItems } from '../../data/queries';
import type { EntryKind } from '../../data/schema';
import { isMonth, monthBounds } from '../../domain/dates';
import { totalsOf } from '../../domain/entries';
import type { Labels } from '../../domain/labels';
import { categoryLabel, inView } from '../../domain/owners';
import {
  buildSearchIndex,
  type CsvStyle,
  emptyFilter,
  type Filter,
  isFiltering,
  searchIndex,
  toCsv,
} from '../../domain/search';
import { Chips, Field, Group } from '../components/fields';
import { Gate } from '../components/gate';
import { MoneyScreen } from '../components/money-screen';
import { useMoneyView } from '../components/use-money-view';
import { ViewChips } from '../components/view-chips';

const kinds = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
  { value: 'payout', label: 'Payout' },
] as const;

const csvStyles = [
  { value: 'serbian', label: 'Excel, Serbian (;)' },
  { value: 'standard', label: 'Standard (,)' },
] as const;

type Props = {
  /** Starts with this category chosen (Overview's rows). */
  category?: string;
  /** Starts with this month's dates (`YYYY-MM`). */
  month?: string;
};

/** Find entries of the open view by text, category, type or dates, and export them as CSV. */
export function MoneySearch({ category, month }: Props) {
  const entries = useEntries();
  const items = useItems();
  const categories = useCategories();
  const scope = useMoneyView();
  const queries = [entries, items, categories, ...scope.queries];
  const [error, setError] = useState<string | null>(null);

  return (
    <MoneyScreen id="money-search" title="Search" scrolls={false} error={error}>
      {queries.every((query) => query.data !== undefined) ? (
        <SearchForm
          entries={(entries.data ?? []).filter((entry) => inView(entry, scope.view))}
          items={items.data ?? []}
          businesses={scope.businesses}
          categories={(categories.data ?? [])
            .filter((c) => scope.categorySpaces.includes(c.space))
            .map((c) => ({ id: c.id, label: categoryLabel(c, scope.view === 'all') }))}
          startCategory={category ?? null}
          startDates={month && isMonth(month) ? monthBounds(month) : null}
          onError={setError}
          viewChips={
            <ViewChips view={scope.view} businesses={scope.live} onChange={scope.setView} />
          }
        />
      ) : (
        <View style={styles.width}>
          <Gate queries={queries} id="money-search">
            {null}
          </Gate>
        </View>
      )}
    </MoneyScreen>
  );
}

const newestFirst = (a: Entry, b: Entry) =>
  a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1;

function SearchForm({
  entries,
  items,
  categories,
  businesses,
  startCategory,
  startDates,
  onError,
  viewChips,
}: {
  entries: Entry[];
  items: Item[];
  categories: { id: string; label: string }[];
  businesses: { id: string; name: string }[];
  startCategory: string | null;
  startDates: DateRange | null;
  onError: (error: string | null) => void;
  viewChips: ReactNode;
}) {
  const today = useToday();
  const insets = useSafeAreaInsets();
  const numberFormat = useNumberFormat();
  const [filter, setFilter] = useState<Filter>({
    ...emptyFilter,
    categoryId: startCategory,
    from: startDates?.from ?? null,
    to: startDates?.to ?? null,
  });
  const [picked, setPicked] = useState<CsvStyle | null>(null);
  const style = picked ?? (numberFormat === 'sr' ? 'serbian' : 'standard');
  const labels: Labels = {
    categories: new Map(categories.map((c) => [c.id, c.label])),
    businesses: new Map(businesses.map((b) => [b.id, b.name])),
    split: new Set(items.map((item) => item.entryId)),
  };
  // Another view has other categories: one that is not in its list must not keep filtering unseen.
  const effective: Filter = {
    ...filter,
    categoryId: categories.some((c) => c.id === filter.categoryId) ? filter.categoryId : null,
  };
  // Typing stays quick in a long history: the list follows the field when there is time.
  const query = useDeferredValue(effective.query);
  const index = buildSearchIndex(entries, items, labels.categories, labels.businesses);
  const found = searchIndex(index, { ...effective, query }).sort(newestFirst);
  const totals = totalsOf(found);

  const exportCsv = () => {
    onError(null);
    shareCsv(toCsv(found, items, labels.categories, labels.businesses, style), today).catch(() =>
      onError('Could not export the file.'),
    );
  };

  return (
    <FlatList
      data={found}
      keyExtractor={(entry) => entry.id}
      renderItem={({ item }) => (
        <SearchResult
          entry={item}
          labels={labels}
          onPress={() => router.push({ pathname: '/money/entry', params: { id: item.id } })}
        />
      )}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      ItemSeparatorComponent={RowGap}
      ListEmptyComponent={
        <ThemedText themeColor="textTertiary" testID="money-search-empty">
          Nothing matches.
        </ThemedText>
      }
      ListHeaderComponent={
        <View style={styles.header}>
          {viewChips}
          <Group>
            <Field
              label="Search"
              value={filter.query}
              onChangeText={(text) => setFilter({ ...effective, query: text })}
              placeholder="Note, item, category or amount"
              returnKeyType="search"
              autoCorrect={false}
              testID="money-search-query"
            />
          </Group>
          <Group title="Type">
            <Chips<EntryKind>
              options={kinds}
              value={filter.kind}
              onChange={(kind) =>
                setFilter({ ...effective, kind: filter.kind === kind ? null : kind })
              }
              label="Type"
              idPrefix="money-search-kind"
            />
          </Group>
          <Group title="Category">
            <Chips
              options={categories.map((c) => ({ value: c.id, label: c.label }))}
              value={effective.categoryId}
              onChange={(id) =>
                setFilter({ ...effective, categoryId: effective.categoryId === id ? null : id })
              }
              label="Category"
              idPrefix="money-search-category"
            />
          </Group>
          <Group title="Dates">
            <DateFilter
              from={filter.from}
              to={filter.to}
              today={today}
              onChange={(range) =>
                setFilter({ ...effective, from: range?.from ?? null, to: range?.to ?? null })
              }
            />
          </Group>
          <View style={styles.bar}>
            <View style={styles.sums}>
              <ThemedText themeColor="textTertiary" testID="money-search-count">
                {`${found.length} ${found.length === 1 ? 'entry' : 'entries'}`}
              </ThemedText>
              {found.length > 0 ? (
                <ThemedText type="footnote" themeColor="textTertiary" testID="money-search-totals">
                  {[
                    `Spent ${formatMinor(totals.expense)}`,
                    `Income ${formatMinor(totals.income)}`,
                    totals.payout === 0 ? null : `Payouts ${formatMinor(totals.payout)}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </ThemedText>
              ) : null}
            </View>
            {isFiltering(effective) ? (
              <TextButton
                label="Clear"
                onPress={() => setFilter(emptyFilter)}
                testID="money-search-clear"
              />
            ) : null}
          </View>
          <Group title="Export">
            <Chips<CsvStyle>
              options={csvStyles}
              value={style}
              onChange={setPicked}
              label="CSV format"
              idPrefix="money-search-csv"
            />
          </Group>
          <PrimaryButton
            label="Export CSV"
            onPress={exportCsv}
            disabled={found.length === 0}
            testID="money-search-export"
          />
        </View>
      }
      contentContainerStyle={[styles.width, { paddingBottom: insets.bottom + Spacing.five }]}
      testID="money-search-content"
    />
  );
}

function RowGap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  width: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  header: { gap: Layout.sectionGap, marginBottom: Layout.sectionGap },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sums: { flex: 1, gap: Spacing.half },
  gap: { height: Spacing.two },
});
