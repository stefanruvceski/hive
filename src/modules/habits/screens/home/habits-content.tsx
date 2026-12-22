import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { LoadingState } from '@/components/ui/loading-state';
import { PrimaryButton } from '@/components/ui/primary-button';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useToday } from '@/hooks/use-today';

import { stripDays } from './components/day-strip';
import { StarterSuggestions } from './components/starter-suggestions';
import { TodoAdd } from './components/todo-add';
import { UndoBar } from './components/undo-bar';
import { HabitList } from './habit-list';
import { addHabit } from './links';
import { useHabitActions } from './use-habit-actions';
import { useTodoActions } from './use-todo-actions';
import { useUndo } from './use-undo';
import { useCompletions, useHabits } from '../../data/queries';
import { useTodos } from '../../data/todo-queries';
import { buildDayList } from '../../domain/day-list';
import { addDays } from '../../domain/schedule';

/**
 * The four states of the list, data first: cached data stays visible if a refetch fails (07 §1,
 * 14 §3). It needs both the habits and the days they were done; to-dos that fail to load are
 * reported inside the list, which works without them.
 */
export function HabitsContent() {
  const insets = useSafeAreaInsets();
  const today = useToday();
  // The day being logged; null = today, also after midnight with the screen open.
  const [picked, setPicked] = useState<string | null>(null);
  const date = picked && picked < today && picked > addDays(today, -stripDays) ? picked : today;
  const habits = useHabits();
  const completions = useCompletions();
  const todos = useTodos(today);
  const { undo, offer, dismiss } = useUndo();
  const habitActions = useHabitActions({ date, onUndo: offer });
  const todoActions = useTodoActions({ today, onUndo: offer });

  const undoBar = undo && (
    <UndoBar
      // Two archives in a row have the same words: the second gets its own time to be undone.
      key={undo.id}
      message={undo.message}
      onUndo={() => {
        undo.run();
        dismiss();
      }}
      onDismiss={dismiss}
    />
  );

  if (habits.data && completions.data) {
    const list = buildDayList({
      habits: habits.data,
      completions: completions.data,
      todos: todos.data ?? [],
      today,
      date,
    });
    const isEmpty =
      habits.data.length === 0 &&
      list.progress.total === 0 &&
      list.overdue.length === 0 &&
      list.upcoming.length === 0 &&
      !todos.isError;
    if (!isEmpty) {
      return (
        <>
          <HabitList
            list={list}
            today={today}
            date={date}
            onPickDate={(day) => setPicked(day === today ? null : day)}
            todosFailed={todos.isError && !todos.data}
            onRetryTodos={() => void todos.refetch()}
            habitActions={habitActions}
            todoActions={todoActions}
          />
          {undoBar}
        </>
      );
    }
    return (
      <View style={[styles.state, { paddingBottom: insets.bottom }]}>
        <Title />
        <TodoAdd onAdd={todoActions.addTodo} />
        <EmptyState
          title="No habits yet"
          description="Add the first thing you want to do every day."
          action={
            <>
              <PrimaryButton label="Add habit" onPress={addHabit} testID="habits-empty-add" />
              <StarterSuggestions onAdd={habitActions.addSuggestions} />
            </>
          }
          testID="habits-empty"
        />
        {undoBar}
      </View>
    );
  }

  return (
    <View style={[styles.state, { paddingBottom: insets.bottom }]}>
      <Title />
      {habits.isError || completions.isError ? (
        <ErrorState
          error={habits.error ?? completions.error}
          onRetry={() => {
            void habits.refetch();
            void completions.refetch();
          }}
          testID="habits-error"
        />
      ) : (
        <LoadingState testID="habits-loading" />
      )}
    </View>
  );
}

function Title() {
  return (
    <ThemedText type="title" role="heading" style={styles.title} testID="habits-title">
      Habits
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  state: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  title: {
    marginHorizontal: Spacing.one,
    marginVertical: Spacing.three,
  },
});
