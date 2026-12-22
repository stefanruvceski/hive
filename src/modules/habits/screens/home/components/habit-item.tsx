import { GlassSurface } from '@/components/ui/glass-surface';
import { SwipeRow } from '@/components/ui/swipe-row';
import { Layout } from '@/constants/theme';
import type { SwipeSide } from '@/utils/swipe';

import { amountInset } from './habit-amount';
import { HabitRow } from './habit-row';
import type { Habit } from '../../../data/queries';
import { isMeasurable } from '../../../domain/goal';
import { DragRow } from '../drag/drag-row';

/**
 * What a row can do. The functions take the habit, so one stable set serves every row and a tick
 * redraws only the row it changed.
 */
export type HabitActions = {
  onToggle: (habitId: string, done: boolean) => void;
  /** Adds a step to `amount`. */
  onAddAmount: (habit: Habit, amount: number | undefined) => void;
  onEnterAmount: (habitId: string) => void;
  onOpen: (habitId: string) => void;
  onEdit: (habitId: string) => void;
  onArchive: (habit: Habit) => void;
  /** Moves a row one place; `key` is `habit-<id>` or `todo-<id>`. */
  onMove: (key: string, delta: -1 | 1) => void;
  /** Which row shows its swipe buttons. */
  onSwipe: (key: string, side: SwipeSide | null) => void;
};

type Props = {
  habit: Habit;
  done: boolean;
  amount?: number;
  streak: number;
  streakUnit: 'day' | 'week';
  note?: string;
  day: string;
  dimmed: boolean;
  openSide: SwipeSide | null;
  /** Off while any row is dragged. */
  swipes: boolean;
  /** Rows of a past day and of "Not today" stay where they are. */
  draggable: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  actions: HabitActions;
};

/** A habit's row with its swipe buttons and its drag. */
export function HabitItem({
  // One by one, no `...rest`: that is a new object on every render, and the row would redraw.
  habit,
  done,
  amount,
  streak,
  streakUnit,
  note,
  day,
  dimmed,
  openSide,
  swipes,
  draggable,
  canMoveUp,
  canMoveDown,
  actions,
}: Props) {
  const key = `habit-${habit.id}`;
  const edit = () => actions.onEdit(habit.id);
  const archive = () => actions.onArchive(habit);
  const row = {
    habit,
    done,
    amount,
    streak,
    streakUnit,
    note,
    day,
    dimmed,
    onToggle: (next: boolean) => actions.onToggle(habit.id, next),
    onAddAmount: () => actions.onAddAmount(habit, amount),
    onEnterAmount: () => actions.onEnterAmount(habit.id),
  };
  const content = (
    <SwipeRow
      open={openSide}
      onOpenChange={(side) => actions.onSwipe(key, side)}
      onEdit={edit}
      onArchive={archive}
      enabled={swipes}
      name={habit.name}
      testID={`habits-swipe-${habit.id}`}>
      <HabitRow
        {...row}
        onOpen={() => actions.onOpen(habit.id)}
        onEdit={edit}
        onArchive={archive}
        onMoveUp={canMoveUp ? () => actions.onMove(key, -1) : undefined}
        onMoveDown={canMoveDown ? () => actions.onMove(key, 1) : undefined}
      />
    </SwipeRow>
  );
  if (!draggable) return content;
  return (
    <DragRow
      dragKey={key}
      timeOfDay={habit.timeOfDay}
      controlInset={isMeasurable(habit) ? amountInset : 0}
      ghost={() => (
        <GlassSurface kind="glass" radius={Layout.radius.row}>
          <HabitRow {...row} />
        </GlassSurface>
      )}>
      {content}
    </DragRow>
  );
}
