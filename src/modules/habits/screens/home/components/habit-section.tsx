import { Fragment, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  FadeInDown,
  FadeOut,
  LinearTransition,
  ReduceMotion,
} from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SwipeSide } from '@/utils/swipe';

import { type HabitActions, HabitItem } from './habit-item';
import { type TodoActions, TodoItem } from './todo-item';
import type { Habit } from '../../../data/queries';
import type { TimeOfDay } from '../../../data/schema';
import type { DayItem } from '../../../domain/day-list';
import { partState } from '../../../domain/day-part';
import { useDropPart } from '../drag/drag-row';
import type { HostView } from '../drag/list-drag';

type Props = {
  timeOfDay: TimeOfDay;
  /** Replaces `timeOfDay` in the section's testID (the "Not today" section). */
  id?: string;
  label: string;
  /** Not asked for on the day: the rows are drawn fainter. */
  dimmed?: boolean;
  /** The hour now (0-23): marks this part "Now", or "Earlier" if it is over with things left. */
  hour?: number;
  /** The habits and to-dos of this part, in list order. */
  items: readonly DayItem<Habit>[];
  /** The day the checks are for: "today", "yesterday", "Monday". */
  day: string;
  /** Which rows can go one place up or down, by key; without it nothing here is dragged. */
  moves?: { up: ReadonlySet<string>; down: ReadonlySet<string> };
  actions: HabitActions & TodoActions;
  /** The row whose swipe buttons are showing, in any section. */
  open: { key: string; side: SwipeSide } | null;
  /** The to-do just added here: it drops in, the ones already there just stand. */
  addedId?: string | null;
};

// A new to-do drops in from above and the rows under it slide down; Reduce Motion turns it off.
const dropIn = FadeInDown.duration(450)
  .withInitialValues({ opacity: 0, transform: [{ translateY: -64 }] })
  .reduceMotion(ReduceMotion.System);
const fadeOut = FadeOut.duration(200).reduceMotion(ReduceMotion.System);
const slide = LinearTransition.duration(300).reduceMotion(ReduceMotion.System);

const isOpenItem = (item: DayItem<Habit>) =>
  item.kind === 'habit' ? !item.view.done : !item.todo.done;

/** A part of the day and its rows: a header over a glass list, as the Settings list groups. */
export function HabitSection({
  timeOfDay,
  id,
  label,
  dimmed = false,
  hour,
  items,
  day,
  moves,
  actions,
  open,
  addedId,
}: Props) {
  const theme = useTheme();
  const sectionRef = useRef<HostView>(null);
  const cardRef = useRef<HostView>(null);
  const dragging = useDropPart(timeOfDay, sectionRef, cardRef, moves !== undefined);
  // The clock only marks real parts of the day, not the faint "Not today" section.
  const state = hour === undefined || dimmed ? null : partState(timeOfDay, hour);
  const openCount = items.filter(isOpenItem).length;
  const testID = `habits-section-${id ?? timeOfDay}`;
  const sideOf = (key: string) => (open?.key === key ? open.side : null);

  // An empty part is only there while a row is lifted, as a place to drop it.
  if (items.length === 0 && !dragging) return null;

  return (
    <Animated.View layout={slide} testID={testID}>
      <View ref={sectionRef} collapsable={false} style={styles.section}>
        <View style={[styles.headerRow, styles.inset]}>
          <ThemedText type="listHeader" role="heading">
            {label}
          </ThemedText>
          {state === 'now' && (
            <View style={[styles.pill, { backgroundColor: theme.accent }]} testID={`${testID}-now`}>
              <ThemedText type="footnote" style={{ color: theme.onAccent }}>
                Now
              </ThemedText>
            </View>
          )}
          {state === 'earlier' && openCount > 0 && (
            <ThemedText type="footnote" themeColor="textTertiary" testID={`${testID}-earlier`}>
              {`Earlier · ${openCount} left`}
            </ThemedText>
          )}
        </View>
        <View ref={cardRef} collapsable={false}>
          <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.list}>
            {items.length === 0 && (
              <View style={styles.empty} testID={`${testID}-empty`}>
                <ThemedText type="footnote" themeColor="textTertiary">
                  Drop here
                </ThemedText>
              </View>
            )}
            {items.map((item, index) => {
              const separator = index > 0 && (
                <View style={[styles.separator, { backgroundColor: theme.separator }]} />
              );
              if (item.kind === 'habit') {
                const { habit, done, amount, streak, streakUnit, note } = item.view;
                const key = `habit-${habit.id}`;
                return (
                  <Fragment key={key}>
                    {separator}
                    <HabitItem
                      habit={habit}
                      done={done}
                      amount={amount}
                      streak={streak}
                      streakUnit={streakUnit}
                      note={note}
                      day={day}
                      dimmed={dimmed}
                      openSide={sideOf(key)}
                      swipes={!dragging}
                      draggable={moves !== undefined}
                      canMoveUp={moves?.up.has(key) ?? false}
                      canMoveDown={moves?.down.has(key) ?? false}
                      actions={actions}
                    />
                  </Fragment>
                );
              }
              const key = `todo-${item.todo.id}`;
              return (
                <Animated.View
                  key={key}
                  entering={item.todo.id === addedId ? dropIn : undefined}
                  exiting={fadeOut}
                  layout={slide}>
                  {separator}
                  <TodoItem
                    todo={item.todo}
                    openSide={sideOf(key)}
                    swipes={!dragging}
                    canMoveUp={moves?.up.has(key) ?? false}
                    canMoveDown={moves?.down.has(key) ?? false}
                    actions={actions}
                  />
                </Animated.View>
              );
            })}
          </GlassSurface>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  pill: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Layout.radius.row,
  },
  inset: {
    marginHorizontal: Layout.listRow.paddingHorizontal,
  },
  list: {
    overflow: 'hidden',
  },
  empty: {
    minHeight: Layout.listDrag.emptyHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginStart: Layout.listRow.paddingHorizontal,
  },
});
