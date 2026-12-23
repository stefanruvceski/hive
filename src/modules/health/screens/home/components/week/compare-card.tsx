import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Layout, Spacing } from '@/constants/theme';

import { Card } from '../../../../components/card';
import { LevelDot } from '../../../../components/level-dot';
import { mondayOf } from '../../../../domain/days';
import type { HealthData } from '../../../../domain/health-data';
import { compareWeeks } from '../../../../domain/progress';
import { insights } from '../../../../domain/recovery';

type Props = { data: HealthData; today: string };

/** Each workout done this week and last week, number by number. */
export function CompareCard({ data, today }: Props) {
  const list = compareWeeks(data, mondayOf(today), today);
  if (list.length === 0) return null;
  return (
    <Card title="Compared with last week" testID="health-compare">
      {list.map((workout) => (
        <View key={workout.title} style={styles.workout}>
          <ThemedText type="action">{workout.title}</ThemedText>
          {workout.metrics.map((metric) => (
            <View
              key={metric.label}
              accessible
              aria-label={`${metric.label}, ${metric.now}, last week ${metric.before}`}
              style={styles.metric}>
              <ThemedText type="hint" style={styles.label}>
                {metric.label}
              </ThemedText>
              <ThemedText type="segment">{metric.now}</ThemedText>
              <ThemedText
                type="hint"
                themeColor={metric.better ? 'accentText' : 'textTertiary'}
                style={styles.change}>
                {metric.better === null
                  ? metric.change
                  : `${metric.change} ${metric.better ? '▲' : '▼'}`}
              </ThemedText>
            </View>
          ))}
        </View>
      ))}
    </Card>
  );
}

/** What tends to come before good and bad nights. */
export function InsightsCard({ data, today }: Props) {
  const list = insights(data, today);
  if (list.length === 0) return null;
  return (
    <Card title="What helps you sleep" testID="health-insights">
      {list.map((insight) => (
        <View key={insight.text} style={styles.insight}>
          <LevelDot level={insight.good ? 'good' : 'warn'} />
          <ThemedText type="stateBody" style={styles.label}>
            {insight.text}
          </ThemedText>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  workout: { gap: Spacing.half },
  metric: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: Spacing.two },
  label: { flex: 1 },
  change: { minWidth: Layout.health.ring.size, textAlign: 'right' },
  insight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
