import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ErrorState } from '@/components/ui/error-state';
import { GlassButton } from '@/components/ui/glass-button';
import { GlassSurface } from '@/components/ui/glass-surface';
import { LoadingState } from '@/components/ui/loading-state';
import { ModuleScreen } from '@/components/ui/module-screen';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { useThemeName } from '@/hooks/use-theme';
import { useToday } from '@/hooks/use-today';

import { HabitCalendar } from './habit-calendar';
import { useArchiveAndLeave } from '../../components/use-archive-and-leave';
import { useKeptHabit } from '../../components/use-kept-habit';
import {
  type Habit,
  useCompletions,
  useSetAmount,
  useSetCompletion,
  useSetSkipped,
} from '../../data/queries';
import { aggregations, formatAmount, isMeasurable } from '../../domain/goal';
import { type HabitStats, habitStats } from '../../domain/habit-stats';
import { lastDays, addDays, scheduleOf } from '../../domain/schedule';
import type { Completion } from '../../domain/streak';
import { habitColor } from '../../habit-color';
import { AmountSheet } from '../home/components/amount-sheet';
import { TextButton } from '../home/components/text-button';
import { askRetry } from '../home/use-undo';

/** How long "Pause for a week" skips, today included. */
const pauseDays = 7;

/** One habit: its streaks and numbers, a calendar to fix past days, a break, Edit and Archive. */
export function HabitsDetail({ id }: { id: string }) {
  const { query, habit, keep } = useKeptHabit(id);
  const completions = useCompletions();
  const archive = useArchiveAndLeave();
  const failed = habit ? completions : query;

  return (
    <ModuleScreen
      id="habits-detail"
      title={habit?.name ?? 'Habit'}
      trailing={
        habit && (
          <GlassButton
            icon={{ ios: 'pencil', android: 'edit', web: 'edit' }}
            label="Edit habit"
            onPress={() => router.push({ pathname: '/habits/[id]', params: { id } })}
            testID="habits-detail-edit"
          />
        )
      }>
      {habit && completions.data ? (
        <HabitDashboard
          habit={habit}
          completions={completions.data}
          onArchive={() => {
            keep(habit);
            archive(habit);
          }}
        />
      ) : failed.isError ? (
        <ErrorState
          error={failed.error}
          onRetry={() => void failed.refetch()}
          testID="habits-detail-error"
        />
      ) : query.data && !habit ? (
        <ThemedText role="alert" testID="habits-detail-missing">
          This habit is archived or was deleted.
        </ThemedText>
      ) : (
        <LoadingState testID="habits-detail-loading" />
      )}
    </ModuleScreen>
  );
}

function HabitDashboard({
  habit,
  completions,
  onArchive,
}: {
  habit: Habit;
  completions: readonly Completion[];
  onArchive: () => void;
}) {
  const today = useToday();
  const scheme = useThemeName();
  const formatDate = useFormatDate();
  const { mutate: setCompletion } = useSetCompletion();
  const { mutate: setAmount } = useSetAmount();
  const { mutate: setSkipped } = useSetSkipped();
  // The day whose amount sheet is open.
  const [amountDate, setAmountDate] = useState<string | null>(null);
  const stats = habitStats(habit, completions, today);
  const measurable = isMeasurable(habit);

  const saveDone = (date: string, done: boolean) =>
    setCompletion(
      { habitId: habit.id, date, done },
      { onError: () => askRetry(() => saveDone(date, done)) },
    );
  const saveAmount = (date: string, amount: number | null) => {
    setAmountDate(null);
    setAmount(
      { habitId: habit.id, date, amount },
      { onError: () => askRetry(() => saveAmount(date, amount)) },
    );
  };
  const skip = (dates: readonly string[], skipped: boolean) =>
    setSkipped(
      { habitId: habit.id, dates, skipped },
      { onError: () => askRetry(() => skip(dates, skipped)) },
    );

  const skippedToday = stats.skipped.has(today);
  const week = lastDays(addDays(today, pauseDays - 1), pauseDays);
  return (
    <>
      <Tiles habit={habit} stats={stats} />
      <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card}>
        <HabitCalendar
          schedule={scheduleOf(habit)}
          done={stats.done}
          skipped={stats.skipped}
          today={today}
          color={habitColor(habit, scheme)}
          onPressDay={(date, done) => (measurable ? setAmountDate(date) : saveDone(date, done))}
        />
      </GlassSurface>
      <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.actions}>
        <ThemedText type="footnote" themeColor="textSecondary" style={styles.hint}>
          {stats.pausedUntil
            ? `Paused until ${formatDate(stats.pausedUntil)}. Your streak is kept.`
            : 'A day off or a holiday? Skipped days keep your streak.'}
        </ThemedText>
        {stats.pausedUntil ? (
          <TextButton
            label="Resume now"
            onPress={() =>
              skip(
                [...stats.skipped].filter((date) => date >= today),
                false,
              )
            }
            testID="habits-detail-resume"
          />
        ) : (
          <>
            {!stats.done.has(today) && (
              <TextButton
                label={skippedToday ? "Don't skip today" : 'Skip today'}
                onPress={() => skip([today], !skippedToday)}
                testID="habits-detail-skip"
              />
            )}
            <TextButton
              label="Pause for a week"
              // A day already done stays done.
              onPress={() =>
                skip(
                  week.filter((date) => !stats.done.has(date)),
                  true,
                )
              }
              testID="habits-detail-pause"
            />
          </>
        )}
      </GlassSurface>
      <TextButton
        label="Archive habit"
        destructive
        onPress={onArchive}
        testID="habits-detail-archive"
      />
      {amountDate && (
        <AmountSheet
          key={amountDate}
          visible
          title={`${habit.name} · ${formatDate(amountDate)}`}
          unit={habit.unit}
          target={habit.target ?? 0}
          quit={habit.quit}
          amount={
            completions.find((row) => row.habitId === habit.id && row.date === amountDate)
              ?.amount ?? undefined
          }
          onSave={(amount) => saveAmount(amountDate, amount)}
          onClear={() => saveAmount(amountDate, null)}
          onClose={() => setAmountDate(null)}
        />
      )}
    </>
  );
}

const spell = ({ value, unit }: { value: number; unit: 'day' | 'week' }) =>
  `${value} ${value === 1 ? unit : `${unit}s`}`;

function Tiles({ habit, stats }: { habit: Habit; stats: HabitStats }) {
  const combined = aggregations.find(({ value }) => value === habit.aggregation)?.label ?? 'Total';
  const tiles = [
    { id: 'streak', value: spell(stats.current), caption: 'Current streak' },
    { id: 'longest', value: spell(stats.longest), caption: 'Longest streak' },
    {
      id: 'rate',
      value: stats.rate === null ? '–' : `${Math.round(stats.rate * 100)}%`,
      caption: 'Last 30 days',
    },
    {
      id: 'total',
      value: String(stats.total),
      caption: habit.quit ? 'Days held out' : 'Days done',
    },
    ...(stats.amounts
      ? [
          {
            id: 'week',
            value: formatAmount(stats.amounts.week, habit.unit),
            caption: `This week · ${combined}`,
          },
          {
            id: 'month',
            value: formatAmount(stats.amounts.month, habit.unit),
            caption: `This month · ${combined}`,
          },
        ]
      : []),
  ];
  return (
    <View style={styles.tiles}>
      {tiles.map(({ id, value, caption }) => (
        <GlassSurface key={id} kind="glass" radius={Layout.radius.row} style={styles.tile}>
          <View accessible aria-label={`${caption}: ${value}`} testID={`habits-detail-${id}`}>
            <ThemedText type="headline">{value}</ThemedText>
            <ThemedText type="footnote" themeColor="textSecondary">
              {caption}
            </ThemedText>
          </View>
        </GlassSurface>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  tile: { flexGrow: 1, flexBasis: '45%', padding: Spacing.three },
  card: { padding: Spacing.three },
  actions: { overflow: 'hidden' },
  hint: { paddingHorizontal: Layout.listRow.paddingHorizontal, paddingTop: Spacing.three },
});
