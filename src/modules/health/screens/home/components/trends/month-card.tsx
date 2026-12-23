import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassButton } from '@/components/ui/glass-button';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { Layout, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Card } from '../../../../components/card';
import { analyzeDay, type DayStatus, isTraining } from '../../../../domain/analysis';
import {
  dateShort,
  daysOfMonth,
  monthName,
  monthOf,
  shiftMonth,
  weekdayOf,
  weekdayShort,
} from '../../../../domain/days';
import type { HealthData } from '../../../../domain/health-data';
import { openDay } from '../../../links';

const words: Record<DayStatus, string> = {
  done: 'done',
  missed: 'missed',
  open: 'today',
  upcoming: 'ahead',
  rest: 'rest',
};

/** The month day by day: done, missed or rest, and any day one tap away. */
export function MonthCard({ data, today }: { data: HealthData; today: string }) {
  const theme = useTheme();
  const ripple = useRipple();
  const [month, setMonth] = useState(monthOf(today));
  const days = daysOfMonth(month);
  const results = days.map((day) => analyzeDay(data, day, today));
  const training = results.filter((day) => isTraining(day) && day.date <= today);
  const done = training.filter((day) => day.status === 'done').length;
  const blanks = weekdayOf(days[0] ?? today) - 1;

  return (
    <Card testID="health-month">
      <View style={styles.header}>
        <GlassButton
          icon={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
          label="Previous month"
          onPress={() => setMonth(shiftMonth(month, -1))}
          testID="health-month-back"
        />
        <View style={styles.title}>
          <ThemedText type="section" role="heading" testID="health-month-title">
            {`${monthName(month)} ${month.slice(0, 4)}`}
          </ThemedText>
          <ThemedText type="hint">{`${done} of ${training.length} done`}</ThemedText>
        </View>
        <GlassButton
          icon={{ ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' }}
          label="Next month"
          disabled={month >= monthOf(today)}
          onPress={() => setMonth(shiftMonth(month, 1))}
          testID="health-month-next"
        />
      </View>
      <View style={styles.grid}>
        {[1, 2, 3, 4, 5, 6, 7].map((weekday) => (
          <View key={weekday} aria-hidden style={styles.cell}>
            <ThemedText type="footnote" maxFontSizeMultiplier={1.3}>
              {weekdayShort(weekday).slice(0, 1)}
            </ThemedText>
          </View>
        ))}
        {Array.from({ length: blanks }, (_, index) => (
          <View key={`blank-${index}`} style={styles.cell} />
        ))}
        {results.map((day) => (
          <Pressable
            key={day.date}
            role="button"
            aria-label={`${dateShort(day.date)}, ${day.plan?.title ?? 'no plan'}, ${words[day.status]}`}
            onPress={() => openDay(day.date)}
            android_ripple={{ ...ripple, borderless: true }}
            testID={`health-month-${day.date}`}
            style={({ pressed }) => [styles.cell, pressFade(pressed)]}>
            <View
              style={[
                styles.day,
                day.status === 'done' && { backgroundColor: theme.accent },
                day.status === 'missed' && { borderColor: theme.textQuaternary, borderWidth: 1 },
                day.date === today && { borderColor: theme.accentStrong, borderWidth: 2 },
              ]}>
              <ThemedText
                type="label"
                maxFontSizeMultiplier={1.2}
                themeColor={
                  day.status === 'done'
                    ? 'onAccent'
                    : day.status === 'upcoming' || day.status === 'rest'
                      ? 'textTertiary'
                      : 'text'
                }>
                {Number(day.date.slice(8))}
              </ThemedText>
            </View>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

const { size } = Layout.health.day;
const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: `${100 / 7}%`,
    minHeight: Layout.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.half,
  },
  day: {
    width: size,
    height: size,
    borderRadius: size / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
