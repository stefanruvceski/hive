import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { Icon } from '@/components/ui/icon';
import { pressFade } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { useFormatDate } from '@/hooks/use-format-date';
import { useTheme } from '@/hooks/use-theme';
import { tapHaptic } from '@/lib/haptics';

import {
  canShowNext,
  monthDays,
  monthMarks,
  monthOf,
  monthTitle,
  shiftMonth,
} from '../../domain/month';
import { type Schedule, weekdayLabels } from '../../domain/schedule';

type Props = {
  schedule: Schedule;
  done: ReadonlySet<string>;
  skipped: ReadonlySet<string>;
  today: string;
  color: string;
  /** A day that already happened was tapped. */
  onPressDay: (date: string, done: boolean) => void;
};

const state: Record<string, string> = { d: 'done', s: 'skipped', o: 'not done', x: 'day off' };

/** One month of a habit as a calendar; tapping a day that has passed marks it done or not done. */
export function HabitCalendar({ schedule, done, skipped, today, color, onPressDay }: Props) {
  // Months back from the current one, so it follows `today` over midnight.
  const [monthsBack, setMonthsBack] = useState(0);
  const month = shiftMonth(monthOf(today), -monthsBack);
  const days = monthDays(month);
  const marks = monthMarks(days, { schedule, done, skipped, today });
  const blanks = Array.from({ length: days[0]?.weekday ?? 0 }, (_, index) => index);
  const next = canShowNext(month, today);

  return (
    <View style={styles.calendar} testID="habits-detail-calendar">
      <View style={styles.header}>
        <GlassButton
          icon={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
          label="Previous month"
          onPress={() => setMonthsBack(monthsBack + 1)}
          testID="habits-detail-previous"
        />
        <ThemedText type="headline" role="heading" testID="habits-detail-month">
          {monthTitle(month)}
        </ThemedText>
        <GlassButton
          icon={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          label="Next month"
          disabled={!next}
          onPress={() => setMonthsBack(monthsBack - 1)}
          testID="habits-detail-next"
        />
      </View>
      <View style={styles.week} aria-hidden>
        {weekdayLabels.map((label) => (
          <View key={label} style={styles.cell}>
            <ThemedText type="footnote" themeColor="textTertiary" maxFontSizeMultiplier={1.4}>
              {label}
            </ThemedText>
          </View>
        ))}
      </View>
      <View style={styles.week}>
        {blanks.map((index) => (
          <View key={`blank-${index}`} style={styles.cell} />
        ))}
        {days.map(({ date, day }, index) => (
          <DayCell
            key={date}
            date={date}
            day={day}
            mark={marks[index] ?? 'f'}
            color={color}
            isToday={date === today}
            onPress={onPressDay}
          />
        ))}
      </View>
    </View>
  );
}

function DayCell({
  date,
  day,
  mark,
  color,
  isToday,
  onPress,
}: {
  date: string;
  day: number;
  mark: string;
  color: string;
  isToday: boolean;
  onPress: (date: string, done: boolean) => void;
}) {
  const theme = useTheme();
  const formatDate = useFormatDate();
  const future = mark === 'f';
  const done = mark === 'd';
  return (
    <Pressable
      role="checkbox"
      aria-checked={done}
      aria-disabled={future}
      disabled={future}
      aria-label={future ? formatDate(date) : `${formatDate(date)}, ${state[mark]}`}
      onPress={() => {
        tapHaptic();
        onPress(date, !done);
      }}
      testID={`habits-detail-day-${date}`}
      style={({ pressed }) => [styles.cell, pressFade(pressed)]}>
      <View
        style={[
          styles.day,
          { borderColor: isToday ? theme.accentStrong : 'transparent' },
          done && { backgroundColor: color, borderColor: color },
          mark === 's' && { borderColor: theme.controlBorder, borderStyle: 'dashed' },
          (future || mark === 'x') && styles.faint,
        ]}>
        {done ? (
          // The number would need a color readable on every habit color; the check has one.
          <Icon
            name={{ ios: 'checkmark', android: 'check', web: 'check' }}
            size={Layout.control.glyph}
            tintColor={theme.background}
          />
        ) : (
          <ThemedText type="footnote" themeColor="text" maxFontSizeMultiplier={1.4}>
            {day}
          </ThemedText>
        )}
      </View>
    </Pressable>
  );
}

const DAY = 36;

const styles = StyleSheet.create({
  calendar: { gap: Spacing.two },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  week: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: `${100 / 7}%`,
    minHeight: Layout.minTouchAndroid - Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
  },
  day: {
    width: DAY,
    height: DAY,
    borderRadius: DAY / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faint: { opacity: 0.4 },
});
