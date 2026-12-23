import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { pressFade, useRipple } from '@/components/ui/press-feedback';
import { TextButton } from '@/components/ui/text-button';
import { Layout, Spacing } from '@/constants/theme';

import { Card } from '../../../../components/card';
import { analyzeWeek, type DayResult, weekLines } from '../../../../domain/analysis';
import { dayShort, mondayOf } from '../../../../domain/days';
import type { HealthData } from '../../../../domain/health-data';
import { openDay, openPlan } from '../../../links';

function noteFor(day: DayResult): string {
  if (day.status === 'done') return '✓';
  if (day.status === 'missed') return 'Missed';
  if (day.status === 'rest') return 'Rest';
  return day.plan?.time ?? '';
}

/** The week's plan day by day, and how it is going. */
export function PlanCard({ data, today }: { data: HealthData; today: string }) {
  const ripple = useRipple();
  const monday = mondayOf(today);
  const week = analyzeWeek(data, monday, today);
  const { days, summary } = week;
  return (
    <Card
      title={data.deloadWeeks.has(monday) ? 'This week, lighter' : 'This week'}
      value={`${summary.done} of ${summary.planned} done`}
      testID="health-plan-card">
      <View>
        {days.map((day) => (
          <Pressable
            key={day.date}
            role="button"
            aria-label={`${dayShort(day.date)}, ${day.plan?.title ?? 'no plan'}, ${noteFor(day) === '✓' ? 'done' : noteFor(day)}`}
            onPress={() => openDay(day.date)}
            android_ripple={ripple}
            testID={`health-plan-${day.date}`}
            style={({ pressed }) => [styles.row, pressFade(pressed)]}>
            <ThemedText type="label" themeColor="textTertiary" style={styles.day}>
              {dayShort(day.date)}
            </ThemedText>
            <ThemedText
              type={day.date === today ? 'segmentSelected' : 'segment'}
              style={styles.title}>
              {day.plan?.title ?? 'No plan'}
            </ThemedText>
            <ThemedText
              type="hint"
              themeColor={day.status === 'done' ? 'accentText' : 'textTertiary'}>
              {noteFor(day)}
            </ThemedText>
          </Pressable>
        ))}
      </View>
      {weekLines(data, week, today)
        .slice(1)
        .map((line) => (
          <ThemedText key={line} type="hint">
            {line}
          </ThemedText>
        ))}
      <TextButton
        label="Change the plan"
        align="start"
        onPress={() => openPlan(monday)}
        testID="health-plan-edit"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: Layout.minTouchAndroid,
  },
  day: { minWidth: Layout.listRow.leading + Spacing.two },
  title: { flex: 1 },
});
