import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { GlassButton } from '@/components/ui/glass-button';
import { PrimaryButton } from '@/components/ui/primary-button';
import { showSnackbar } from '@/components/ui/snackbar';
import { UndoBar } from '@/components/ui/undo-bar';
import { Wallpaper } from '@/components/ui/wallpaper';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';
import { goBack } from '@/utils/navigation';

import { Day, type SwipedRow } from './components/day';
import { MonthTotals } from './components/month-totals';
import { useBudgets } from '../../data/budget-queries';
import {
  type Entry,
  type Removed,
  useCategories,
  useDeleteEntry,
  useEntries,
  useItems,
  useRestoreEntries,
} from '../../data/queries';
import { useGenerateRecurring } from '../../data/recurring-queries';
import { budgetsInUse } from '../../domain/budgets';
import {
  monthBounds,
  monthLabel,
  monthOf,
  monthWindow,
  sameDayIn,
  shiftMonth,
} from '../../domain/dates';
import { groupByDay, totalsOf } from '../../domain/entries';
import type { Labels } from '../../domain/labels';
import { categoryLabel, inView } from '../../domain/owners';
import { likelyDuplicates } from '../../domain/receipt-groups';
import { BudgetStrip } from '../components/budget-strip';
import { Gate } from '../components/gate';
import { ReceiptImport } from '../components/receipt-import';
import { Stepper } from '../components/stepper';
import { useMoneyView } from '../components/use-money-view';
import { ViewChips } from '../components/view-chips';

/** A new entry in the month being looked at: today, or the same day of another month. */
const addEntry = (month: string, today: string) =>
  router.push(
    month === monthOf(today)
      ? '/money/entry'
      : { pathname: '/money/entry', params: { date: sameDayIn(month, today) } },
  );

/** Money's entry screen: the open space, one month at a time, newest day first. */
export function MoneyHome() {
  const today = useToday();
  const [month, setMonth] = useState(monthOf(today));
  const generate = useGenerateRecurring();
  const { mutate } = generate;

  // Entries owed by recurring rules appear when the module opens and when the day changes.
  useEffect(() => {
    mutate(today);
  }, [mutate, today]);

  return (
    <Wallpaper style={styles.container} testID="money-screen">
      <SafeAreaView edges={['top', 'right', 'left']} style={styles.container}>
        <View style={[styles.header, styles.width]}>
          <GlassButton
            icon={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
            label="Back"
            onPress={() => goBack()}
            testID="money-back"
          />
          <View style={styles.actions}>
            <GlassButton
              icon={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
              label="Search"
              onPress={() => router.push('/money/search')}
              testID="money-search-open"
            />
            <GlassButton
              icon={{ ios: 'chart.bar', android: 'bar_chart', web: 'bar_chart' }}
              label="Overview"
              onPress={() =>
                router.push(
                  month === monthOf(today)
                    ? '/money/overview'
                    : { pathname: '/money/overview', params: { month } },
                )
              }
              testID="money-overview-open"
            />
            <GlassButton
              icon={{ ios: 'gearshape', android: 'settings', web: 'settings' }}
              label="Money settings"
              onPress={() => router.push('/money/settings')}
              testID="money-settings-open"
            />
            <GlassButton
              icon={{ ios: 'plus', android: 'add', web: 'add' }}
              label="Add entry"
              onPress={() => addEntry(month, today)}
              testID="money-add"
            />
          </View>
        </View>
        <MoneyContent today={today} month={month} onMonth={setMonth} />
      </SafeAreaView>
    </Wallpaper>
  );
}

// Four states, data first: cached data stays visible if a refetch fails (07 §1, 14 §3).
function MoneyContent({
  today,
  month,
  onMonth,
}: {
  today: string;
  month: string;
  onMonth: (month: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const range = monthWindow(month);
  const entries = useEntries(range);
  const items = useItems(range);
  const later = useEntries({ from: monthBounds(shiftMonth(month, 1)).from });
  const categories = useCategories();
  const budgets = useBudgets();
  const scope = useMoneyView();
  const remove = useDeleteEntry();
  const restore = useRestoreEntries();
  const [swiped, setSwiped] = useState<SwipedRow>(null);
  const [removed, setRemoved] = useState<Removed | null>(null);

  const ofMonth = (entries.data ?? []).filter((entry) => monthOf(entry.date) === month);
  const mine = ofMonth.filter((entry) => inView(entry, scope.view));
  const queries = [entries, items, categories, budgets, ...scope.queries];
  const ready = queries.every((query) => query.data !== undefined);
  const showOwner = scope.view === 'all' && scope.live.length > 0;
  const labels: Labels = {
    categories: new Map((categories.data ?? []).map((c) => [c.id, categoryLabel(c, showOwner)])),
    businesses: new Map(scope.businesses.map((b) => [b.id, b.name])),
    split: new Set((items.data ?? []).map((item) => item.entryId)),
  };
  // Months to come open up only when something is planned in them.
  const planned = (later.data ?? []).some(
    (entry) => monthOf(entry.date) > month && inView(entry, scope.view),
  );
  const canGoOn = month < monthOf(today) || planned;

  const deleteEntry = (entry: Entry) =>
    remove.mutate(entry.id, {
      onSuccess: setRemoved,
      onError: () =>
        showSnackbar({ message: 'Could not delete the entry. Try again.', tone: 'error' }),
    });
  const undo = () => {
    if (!removed) return;
    restore.mutate(removed, {
      onError: () => showSnackbar({ message: 'Could not bring the entry back.', tone: 'error' }),
    });
    setRemoved(null);
  };

  // Day by day, only the days on screen are rendered: a busy month is hundreds of rows.
  return (
    <>
      <FlatList
        data={ready ? groupByDay(mine) : []}
        keyExtractor={(day) => day.date}
        renderItem={({ item }) => (
          <Day
            day={item}
            today={today}
            labels={labels}
            showOwner={showOwner}
            duplicates={likelyDuplicates(item.entries)}
            swiped={swiped}
            onSwipe={setSwiped}
            onDelete={deleteEntry}
          />
        )}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <ThemedText type="title" role="heading" testID="money-title">
              Money
            </ThemedText>
            <ReceiptImport />
            <ViewChips view={scope.view} businesses={scope.live} onChange={scope.setView} />
            <Stepper
              label={monthLabel(month)}
              unit="month"
              onPrevious={() => onMonth(shiftMonth(month, -1))}
              onNext={canGoOn ? () => onMonth(shiftMonth(month, 1)) : undefined}
              idPrefix="money-month"
            />
            <Gate queries={queries} id="money">
              {mine.length === 0 ? (
                <EmptyState
                  title="Nothing this month"
                  description="Add what you earn and spend, and it adds up here."
                  action={
                    <PrimaryButton
                      label="Add entry"
                      onPress={() => addEntry(month, today)}
                      testID="money-empty-add"
                    />
                  }
                  testID="money-empty"
                />
              ) : (
                <MonthTotals totals={totalsOf(mine)} />
              )}
              <BudgetStrip
                budgets={budgetsInUse(
                  ofMonth,
                  items.data ?? [],
                  categories.data ?? [],
                  budgets.data ?? [],
                  scope.view,
                  month,
                )}
                month={month}
              />
            </Gate>
          </View>
        }
        ItemSeparatorComponent={DayGap}
        contentContainerStyle={[styles.width, { paddingBottom: insets.bottom + Spacing.six }]}
        testID="money-content"
      />
      {removed ? (
        <UndoBar
          key={removed.entries[0]?.id}
          message="Entry deleted"
          onUndo={undo}
          onDismiss={() => setRemoved(null)}
          idPrefix="money"
        />
      ) : null}
    </>
  );
}

function DayGap() {
  return <View style={styles.dayGap} />;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  width: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.two },
  listHeader: { gap: Layout.sectionGap, marginBottom: Layout.sectionGap },
  dayGap: { height: Layout.sectionGap },
});
