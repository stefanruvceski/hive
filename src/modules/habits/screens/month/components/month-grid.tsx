import { type ComponentRef, useRef } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme, useThemeName } from '@/hooks/use-theme';

import { CELL_WIDTH, MonthRow } from './month-row';
import type { Habit } from '../../../data/queries';
import { amountsByHabit, doneDatesFor, isMeasurable, skippedDatesFor } from '../../../domain/goal';
import { monthAmounts, type MonthDay, monthMarks } from '../../../domain/month';
import { scheduleOf } from '../../../domain/schedule';
import type { Completion } from '../../../domain/streak';
import { habitColor } from '../../../habit-color';

type Props = {
  habits: Habit[];
  days: MonthDay[];
  completions: readonly Completion[];
  today: string;
  onToggle: (habitId: string, date: string, done: boolean) => void;
  /** A measurable habit asks for an amount instead of toggling. */
  onOpenAmount: (habitId: string, date: string) => void;
};

const weekdayInitials = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** Rows grow with the text size up to here; the names then wrap to two lines. */
const MAX_SCALE = 1.6;

/**
 * Habits as rows, days as columns. The names stay put while the days scroll sideways, so the grid
 * fits a narrow phone. A cell is a 48 pt touch target; future days can't be touched.
 */
export function MonthGrid({ habits, days, completions, today, onToggle, onOpenAmount }: Props) {
  const theme = useTheme();
  const themeName = useThemeName();
  const scale = Math.min(MAX_SCALE, Math.max(1, useWindowDimensions().fontScale));
  const height = Layout.minTouchAndroid * scale;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewportWidth = useRef(0);
  const done = doneDatesFor(habits, completions);
  const skipped = skippedDatesFor(completions);
  const amounts = amountsByHabit(completions);

  // Opens on today, centered; a month without today starts at its first day.
  const centerOnToday = () => {
    const index = days.findIndex(({ date }) => date === today);
    const x = index < 0 ? 0 : index * CELL_WIDTH + CELL_WIDTH / 2;
    scroll.current?.scrollTo({ x: Math.max(0, x - viewportWidth.current / 2), animated: false });
  };

  return (
    <GlassSurface kind="glass" radius={Layout.radius.row} style={styles.card}>
      <View style={styles.grid} testID="habits-month-grid">
        <View style={styles.names}>
          <View style={{ height }} />
          {habits.map((habit) => (
            <View key={habit.id} style={[styles.name, { height }]}>
              <ThemedText
                type="footnote"
                themeColor="text"
                numberOfLines={2}
                maxFontSizeMultiplier={MAX_SCALE}>
                {habit.emoji} {habit.name}
              </ThemedText>
            </View>
          ))}
        </View>
        <ScrollView
          // A new month starts at its own place: two months of 31 days have the same size, so
          // `onContentSizeChange` alone would leave it where the last one was scrolled to.
          key={days[0]?.date}
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          onLayout={(event) => {
            viewportWidth.current = event.nativeEvent.layout.width;
          }}
          onContentSizeChange={centerOnToday}
          testID="habits-month-scroll">
          <View>
            <View style={styles.row}>
              {days.map(({ date, day, weekday }) => (
                <View
                  key={date}
                  style={[
                    styles.day,
                    { height },
                    date === today && { backgroundColor: theme.accentFill },
                  ]}
                  testID={date === today ? 'habits-month-today' : undefined}>
                  <ThemedText
                    type="footnote"
                    themeColor="textTertiary"
                    maxFontSizeMultiplier={MAX_SCALE}>
                    {weekdayInitials[weekday]}
                  </ThemedText>
                  <ThemedText
                    type="footnote"
                    themeColor={date === today ? 'accentText' : 'text'}
                    maxFontSizeMultiplier={MAX_SCALE}>
                    {day}
                  </ThemedText>
                </View>
              ))}
            </View>
            {habits.map((habit) => (
              <MonthRow
                key={habit.id}
                habitId={habit.id}
                name={habit.name}
                color={habitColor(habit, themeName)}
                quit={habit.quit ?? false}
                target={isMeasurable(habit) ? (habit.target ?? 0) : null}
                unit={habit.unit ?? null}
                days={days}
                marks={monthMarks(days, {
                  schedule: scheduleOf(habit),
                  done: done.get(habit.id),
                  skipped: skipped.get(habit.id),
                  today,
                })}
                amounts={isMeasurable(habit) ? monthAmounts(days, amounts.get(habit.id)) : ''}
                today={today}
                height={height}
                onToggle={onToggle}
                onOpenAmount={onOpenAmount}
              />
            ))}
          </View>
        </ScrollView>
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  grid: { flexDirection: 'row' },
  names: {
    width: Layout.minTouchAndroid * 2,
    paddingStart: Spacing.three,
  },
  row: { flexDirection: 'row' },
  day: {
    width: CELL_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { justifyContent: 'center' },
});
