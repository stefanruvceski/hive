import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { type AppTint, Layout, SleepColors, Spacing } from '@/constants/theme';
import { useThemeName } from '@/hooks/use-theme';
import { countLabel } from '@/utils/plural';

import { Card } from '../../../../components/card';
import { Chart, type ChartEntry } from '../../../../components/chart';
import { type WeekPoint, weeklyTrends } from '../../../../domain/analysis';
import { addDays, dateShort, mondayOf, weekRange } from '../../../../domain/days';
import { between, type HealthData } from '../../../../domain/health-data';
import { average, formatKg, formatSigned } from '../../../../domain/numbers';
import { weightPerWeek, weightTrend } from '../../../../domain/progress';
import { averageOf } from '../../../../domain/recovery';
import { nightStats, type NightStats, shareOf } from '../../../../domain/sleep';

type Base = { data: HealthData; today: string; weeks: number };

const mondays = ({ today, weeks }: Base) =>
  Array.from({ length: weeks }, (_, index) => addDays(mondayOf(today), (index - weeks + 1) * 7));

const axis = (base: Base) => ({
  from: dateShort(mondays(base)[0] ?? base.today),
  to: dateShort(base.today),
});

/** One number of each week's training. */
export function weekChart({
  id,
  title,
  kind,
  tint,
  value,
  format,
  flip = false,
  ...base
}: Base & {
  id: string;
  title: string;
  kind: 'line' | 'bar';
  tint: AppTint;
  value: (week: WeekPoint) => number | null;
  format: (value: number) => string;
  flip?: boolean;
}) {
  const entries = weeklyTrends(base.data, base.today, base.weeks).map((week): ChartEntry => ({
    key: week.monday,
    label: weekRange(week.monday),
    value: value(week),
  }));
  if (entries.every((entry) => !entry.value)) return null;
  return (
    <Card key={id} title={title} testID={`health-trend-${id}`}>
      <Chart
        kind={kind}
        entries={entries}
        format={format}
        tint={tint}
        flip={flip}
        label={`${title}, week by week`}
        {...axis(base)}
        testID={`health-chart-${id}`}
      />
    </Card>
  );
}

/** The week's average of one recovery value: a single night says little. */
export function recoveryChart({
  field,
  title,
  tint,
  format,
  goal = null,
  ...base
}: Base & {
  field: 'hrv' | 'restingHr' | 'sleepSeconds';
  title: string;
  tint: AppTint;
  format: (value: number) => string;
  goal?: { value: number; label: string } | null;
}) {
  const entries = mondays(base).map((monday): ChartEntry => ({
    key: monday,
    label: weekRange(monday),
    value: averageOf(base.data, monday, addDays(monday, 6), field),
  }));
  if (entries.every((entry) => entry.value === null)) return null;
  return (
    <Card key={field} title={title} testID={`health-trend-${field}`}>
      <Chart
        kind="line"
        entries={entries}
        format={format}
        tint={tint}
        goal={goal}
        label={`${title}, weekly average`}
        {...axis(base)}
        testID={`health-chart-${field}`}
      />
    </Card>
  );
}

export function weightChart(base: Base) {
  const trend = weightTrend(base.data.weights);
  const from = mondays(base)[0] ?? base.today;
  const entries = between(trend, from, base.today).map((point): ChartEntry => ({
    key: point.date,
    label: dateShort(point.date),
    value: point.kg,
  }));
  if (entries.length === 0) return null;
  const perWeek = weightPerWeek(trend, base.today);
  const goal = base.data.prefs.targets.weightGoalKg;
  return (
    <Card
      key="weight"
      title="Weight"
      value={perWeek === null ? undefined : `${formatSigned(perWeek, 'kg')} a week`}
      testID="health-trend-weight">
      <Chart
        kind="line"
        entries={entries}
        format={formatKg}
        tint="health"
        goal={goal === null ? null : { value: goal, label: 'goal' }}
        label="Weight, seven-day average"
        {...axis(base)}
        testID="health-chart-weight"
      />
    </Card>
  );
}

/** Deep and REM as a share of the sleep, each week, against what is usual for adults. */
export function stagesChart(base: Base) {
  const nights = between(base.data.nights, mondays(base)[0] ?? base.today, base.today)
    .map((night) => nightStats(night))
    .filter((stats) => stats.staged);
  return nights.length === 0 ? null : <StagesCard key="stages" nights={nights} />;
}

function StagesCard({ nights }: { nights: readonly NightStats[] }) {
  const colors = SleepColors[useThemeName()];
  const mean = (kind: 'deep' | 'rem' | 'light') =>
    Math.round(average(nights.map((stats) => shareOf(stats, kind))) ?? 0);
  const parts = [
    { kind: 'deep' as const, name: 'Deep', usual: '13–23%' },
    { kind: 'rem' as const, name: 'REM', usual: '20–25%' },
    { kind: 'light' as const, name: 'Light', usual: 'the rest' },
  ];
  return (
    <Card
      title="Sleep stages"
      value={countLabel(nights.length, 'night')}
      testID="health-trend-stages">
      <View aria-hidden style={styles.stack}>
        {parts.map(({ kind }) => (
          <View key={kind} style={{ flex: mean(kind), backgroundColor: colors[kind] }} />
        ))}
      </View>
      {parts.map(({ kind, name, usual }) => (
        <View key={kind} style={styles.row}>
          <View style={[styles.dot, { backgroundColor: colors[kind] }]} />
          <ThemedText type="segment" style={styles.name}>
            {name}
          </ThemedText>
          <ThemedText type="segmentSelected">{`${mean(kind)}%`}</ThemedText>
          <ThemedText type="hint" style={styles.usual}>
            {`usual ${usual}`}
          </ThemedText>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: {
    flexDirection: 'row',
    height: Layout.health.night.lane,
    borderRadius: Layout.health.night.lane / 2,
    overflow: 'hidden',
    gap: Spacing.half,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  dot: {
    width: Layout.health.dot,
    height: Layout.health.dot,
    borderRadius: Layout.health.dot / 2,
  },
  name: { flex: 1 },
  usual: { minWidth: Layout.health.badge.width, textAlign: 'right' },
});
