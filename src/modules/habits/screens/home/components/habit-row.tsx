import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { pressFade } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { useThemeName } from '@/hooks/use-theme';

import { HabitAmount } from './habit-amount';
import { HabitCheck } from './habit-check';
import type { Habit } from '../../../data/queries';
import { amountOfTarget, amountStep, formatAmount, isMeasurable } from '../../../domain/goal';
import { habitColor } from '../../../habit-color';

type Props = {
  habit: Habit;
  done: boolean;
  /** What a measurable habit was given on the day. */
  amount?: number;
  streak: number;
  /** What the streak counts: days, or weeks for a habit with a weekly target. */
  streakUnit: 'day' | 'week';
  /** A second line: today's amount, this week's progress, or that the day is skipped. */
  note?: string;
  /** The day the check is for, as people say it: "today", "yesterday", "Monday". */
  day?: string;
  /** Not asked for on the day: drawn fainter. */
  dimmed?: boolean;
  onToggle: (done: boolean) => void;
  onAddAmount: () => void;
  onEnterAmount: () => void;
  /** Opens the habit. */
  onOpen?: () => void;
  /** Screen-reader alternatives to the swipe buttons and the drag. */
  onEdit?: () => void;
  onArchive?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
};

const onDay = (day: string) => (day === 'today' || day === 'yesterday' ? day : `on ${day}`);

/** One habit in its part of the day: emoji, name and streak, and the check or amount of the day. */
export function HabitRow({
  habit,
  done,
  amount,
  streak,
  streakUnit,
  note,
  day = 'today',
  dimmed = false,
  onToggle,
  onAddAmount,
  onEnterAmount,
  onOpen,
  onEdit,
  onArchive,
  onMoveUp,
  onMoveDown,
}: Props) {
  const scheme = useThemeName();
  const quit = habit.quit;
  const measurable = isMeasurable(habit);
  const actions = [
    ...(onEdit ? [{ name: 'edit', label: 'Edit' }] : []),
    ...(onArchive ? [{ name: 'archive', label: 'Archive' }] : []),
    ...(onEdit && measurable ? [{ name: 'amount', label: 'Enter an amount' }] : []),
    ...(onMoveUp ? [{ name: 'moveUp', label: 'Move up' }] : []),
    ...(onMoveDown ? [{ name: 'moveDown', label: 'Move down' }] : []),
  ];
  const run: Record<string, (() => void) | undefined> = {
    activate: onOpen,
    edit: onEdit,
    archive: onArchive,
    amount: onEnterAmount,
    moveUp: onMoveUp,
    moveDown: onMoveDown,
  };
  return (
    <View style={[styles.row, dimmed && styles.dimmed]} testID={`habits-item-${habit.id}`}>
      {/* Grows and wraps instead of running past the card (agent-rules/03 §2). Swiping and dragging
          are not available to a screen reader, so Edit, Archive and Move are custom actions here. */}
      <Pressable
        role={onOpen ? 'button' : undefined}
        accessible={actions.length > 0 || onOpen !== undefined}
        accessibilityActions={actions}
        onAccessibilityAction={(event) => run[event.nativeEvent.actionName]?.()}
        accessibilityHint={onOpen ? 'Shows its history' : undefined}
        onPress={onOpen}
        disabled={!onOpen}
        style={({ pressed }) => [styles.open, pressFade(pressed)]}
        testID={`habits-item-text-${habit.id}`}>
        <View style={styles.leading} aria-hidden>
          <ThemedText>{habit.emoji}</ThemedText>
        </View>
        <View style={styles.text}>
          <ThemedText>{habit.name}</ThemedText>
          <ThemedText
            type="footnote"
            themeColor="textSecondary"
            testID={`habits-streak-${habit.id}`}>
            {`${quit ? 'Avoid · ' : ''}Streak: ${streak} ${streak === 1 ? streakUnit : `${streakUnit}s`}`}
          </ThemedText>
          {note ? (
            <ThemedText
              type="footnote"
              themeColor="textSecondary"
              testID={`habits-note-${habit.id}`}>
              {note}
            </ThemedText>
          ) : null}
        </View>
      </Pressable>
      {measurable ? (
        <HabitAmount
          color={habitColor(habit, scheme)}
          amount={amount}
          target={habit.target ?? 0}
          quit={quit}
          done={done}
          label={`Log amount: ${habit.name}`}
          value={amountOfTarget(amount, habit)}
          hint={`Adds ${formatAmount(amountStep(habit.target ?? 0), habit.unit)}. Hold to enter an amount.`}
          onPress={onAddAmount}
          onLongPress={onEnterAmount}
          testID={`habits-amount-${habit.id}`}
        />
      ) : (
        <HabitCheck
          color={habitColor(habit, scheme)}
          checked={done}
          label={`${quit ? 'Held out' : 'Done'} ${onDay(day)}: ${habit.name}`}
          onPress={() => onToggle(!done)}
          testID={`habits-check-${habit.id}`}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: Layout.listRow.minHeight,
    paddingHorizontal: Layout.listRow.paddingHorizontal,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.listRow.gap,
  },
  // The whole height of the row opens the habit, not just the words.
  open: {
    flex: 1,
    minHeight: Layout.listRow.minHeight,
    paddingVertical: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Layout.listRow.gap,
  },
  leading: {
    width: Layout.listRow.leading,
    alignItems: 'center',
  },
  dimmed: {
    opacity: 0.55,
  },
  text: {
    flex: 1,
    gap: Spacing.half,
  },
});
