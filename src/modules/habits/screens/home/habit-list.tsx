import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Layout, MaxContentWidth, Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import type { SwipeSide } from '@/utils/swipe';

import { AmountSheet } from './components/amount-sheet';
import { DayStrip } from './components/day-strip';
import { HabitSection } from './components/habit-section';
import { LaterCard } from './components/later-card';
import { OverdueCard } from './components/overdue-card';
import { TextButton } from './components/text-button';
import { TodoAdd } from './components/todo-add';
import { TodoEditSheet } from './components/todo-edit-sheet';
import {
  DragLayer,
  type HostView,
  ListDragProvider,
  useListDragController,
} from './drag/list-drag';
import type { useHabitActions } from './use-habit-actions';
import type { useTodoActions } from './use-todo-actions';
import type { Habit } from '../../data/queries';
import { dayName, type DayList, progressText } from '../../domain/day-list';
import { applyDrop, type DropTarget, moveBy, rowKey } from '../../domain/reorder';
import type { Todo } from '../../domain/todos';

type Props = {
  list: DayList<Habit>;
  today: string;
  /** The day the list shows and logs: today, or one of the days before it. */
  date: string;
  onPickDate: (date: string) => void;
  /** The to-dos could not be read; the habits still work. */
  todosFailed: boolean;
  onRetryTodos: () => void;
  habitActions: ReturnType<typeof useHabitActions>;
  todoActions: ReturnType<typeof useTodoActions>;
};

/** The habits and to-dos of a day by part of the day, with everything that is done to them. */
export function HabitList({
  list,
  today,
  date,
  onPickDate,
  todosFailed,
  onRetryTodos,
  habitActions,
  todoActions,
}: Props) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const contentRef = useRef<HostView>(null);
  // The to-do whose edit sheet is open, and the measurable habit whose amount sheet is.
  const [editingTodo, setEditingTodo] = useState<string | null>(null);
  const [amountFor, setAmountFor] = useState<string | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  // One row shows its swipe buttons at a time.
  const [open, setOpen] = useState<{ key: string; side: SwipeSide } | null>(null);
  const hour = useNow().getHours();

  const { rows } = list;
  const isToday = date === today;
  const day = dayName(date, today);
  const drop = (key: string, target: DropTarget) => {
    const changes = applyDrop(rows, key, target);
    if (changes.length > 0) habitActions.saveOrder(changes);
  };
  const drag = useListDragController({ scrollRef, contentRef, onDrop: drop });
  const shown = rows.filter((row) => row.visible).map(rowKey);
  // A past day is only for logging: its rows are not dragged.
  const moves = isToday
    ? {
        up: new Set(shown.filter((key) => moveBy(rows, key, -1) !== null)),
        down: new Set(shown.filter((key) => moveBy(rows, key, 1) !== null)),
      }
    : undefined;

  const moveRow = (key: string, delta: -1 | 1) => {
    const target = moveBy(rows, key, delta);
    if (target) drop(key, target);
  };
  // Read when it is used, so a tick (which makes new `rows`) does not hand every row new actions.
  const latestMove = useRef(moveRow);
  useEffect(() => {
    latestMove.current = moveRow;
  });
  const actions = {
    ...habitActions,
    onEnterAmount: setAmountFor,
    onToggleTodo: todoActions.saveTodoDone,
    onEditTodo: setEditingTodo,
    onDeleteTodo: todoActions.deleteTodo,
    onMove: (key: string, delta: -1 | 1) => latestMove.current(key, delta),
    onSwipe: (key: string, side: SwipeSide | null) => setOpen(side ? { key, side } : null),
  };

  const dayHabits = [
    ...list.parts.flatMap((part) =>
      part.items.flatMap((item) => (item.kind === 'habit' ? [item.view] : [])),
    ),
    ...list.notDue,
  ];
  const dayTodos = [
    ...list.parts.flatMap((part) =>
      part.items.flatMap((item) => (item.kind === 'todo' ? [item.todo] : [])),
    ),
    ...list.overdue,
    ...list.upcoming,
  ];
  const sheetHabit = dayHabits.find((view) => view.habit.id === amountFor);
  const sheetTodo = dayTodos.find((todo) => todo.id === editingTodo);
  /** The cards know ids; what is done to a to-do needs the whole row, to be able to undo it. */
  const withTodo = (run: (todo: Todo) => void) => (id: string) => {
    const todo = dayTodos.find((item) => item.id === id);
    if (todo) run(todo);
  };
  const saveAmount = (habitId: string, amount: number | null) => {
    setAmountFor(null);
    habitActions.saveAmount(habitId, amount);
  };
  const progress = progressText(list.progress);

  return (
    <ListDragProvider handlers={drag.handlers} lifted={drag.active?.key ?? null}>
      <ScrollView
        ref={scrollRef}
        scrollEnabled={drag.scrollEnabled}
        onScroll={drag.onScroll}
        scrollEventThrottle={16}
        // Add (and the part-of-day picker) work with the first tap while the keyboard is open.
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.width, { paddingBottom: insets.bottom + Spacing.six }]}
        testID="habits-list">
        <View ref={contentRef} collapsable={false} style={styles.list}>
          <View style={styles.title}>
            <ThemedText type="title" role="heading" testID="habits-title">
              Habits
            </ThemedText>
            {progress ? (
              <ThemedText themeColor="textSecondary" testID="habits-progress">
                {isToday ? progress : `${progress} ${day}`}
              </ThemedText>
            ) : null}
          </View>
          {/* The same space under it as between two sections (a section's bottom margin). */}
          <View style={styles.top}>
            <DayStrip today={today} value={date} onChange={onPickDate} />
            {isToday ? (
              <>
                <TodoAdd onAdd={(todo) => setAddedId(todoActions.addTodo(todo))} />
                {todosFailed && <TodosFailed onRetry={onRetryTodos} />}
                <OverdueCard
                  todos={list.overdue}
                  onMoveToToday={withTodo((todo) => todoActions.moveToToday([todo]))}
                  onMoveToTomorrow={withTodo((todo) => todoActions.moveToTomorrow([todo]))}
                  onMoveAll={() => todoActions.moveToToday(list.overdue)}
                  onDone={withTodo(todoActions.finishTodo)}
                  onDelete={withTodo(todoActions.deleteTodo)}
                />
              </>
            ) : (
              <TextButton
                label="Back to today"
                onPress={() => onPickDate(today)}
                testID="habits-day-today"
              />
            )}
          </View>
          {list.parts.map((part) => (
            <HabitSection
              key={part.timeOfDay}
              {...part}
              day={day}
              moves={moves}
              hour={isToday ? hour : undefined}
              actions={actions}
              open={open}
              addedId={addedId}
            />
          ))}
          <HabitSection
            timeOfDay="anytime"
            id="not-today"
            label={isToday ? 'Not today' : 'Not planned'}
            items={list.notDue.map((view) => ({ kind: 'habit', view }))}
            dimmed
            day={day}
            actions={actions}
            open={open}
          />
          <LaterCard
            todos={list.upcoming}
            onEdit={setEditingTodo}
            onMoveToToday={withTodo((todo) => todoActions.moveToToday([todo]))}
            onDelete={withTodo(todoActions.deleteTodo)}
          />
          <DragLayer active={drag.active} hover={drag.hover} motion={drag.motion} />
        </View>
        {sheetHabit && (
          <AmountSheet
            key={sheetHabit.habit.id}
            visible
            title={sheetHabit.habit.name}
            unit={sheetHabit.habit.unit}
            target={sheetHabit.habit.target ?? 0}
            quit={sheetHabit.habit.quit}
            amount={sheetHabit.amount}
            onSave={(amount) => saveAmount(sheetHabit.habit.id, amount)}
            onClear={() => saveAmount(sheetHabit.habit.id, null)}
            onClose={() => setAmountFor(null)}
          />
        )}
        {sheetTodo && (
          <TodoEditSheet
            key={sheetTodo.id}
            visible
            title={sheetTodo.title}
            timeOfDay={sheetTodo.timeOfDay}
            date={sheetTodo.date}
            onSave={(edit) => {
              setEditingTodo(null);
              todoActions.saveTodoEdit(sheetTodo.id, edit);
            }}
            onClose={() => setEditingTodo(null)}
          />
        )}
      </ScrollView>
    </ListDragProvider>
  );
}

function TodosFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <GlassSurface
      kind="glass"
      radius={Layout.radius.row}
      style={styles.failed}
      testID="habits-todos-error">
      <ThemedText role="alert" style={styles.failedText}>
        {"Your to-dos didn't load."}
      </ThemedText>
      <TextButton label="Try again" onPress={onRetry} testID="habits-todos-retry" />
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  width: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Layout.screenMargin,
  },
  list: {
    gap: Spacing.two,
  },
  top: {
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  title: {
    marginHorizontal: Spacing.one,
    marginTop: Spacing.three,
    marginBottom: Spacing.two,
    gap: Spacing.half,
  },
  failed: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Layout.listRow.paddingHorizontal,
  },
  failedText: { flex: 1, paddingVertical: Spacing.two },
});
