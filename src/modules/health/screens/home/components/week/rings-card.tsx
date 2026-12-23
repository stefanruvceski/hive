import { StyleSheet, View } from 'react-native';

import type { AppTint } from '@/constants/theme';
import { Spacing } from '@/constants/theme';

import { Card } from '../../../../components/card';
import { ProgressBar } from '../../../../components/progress-bar';
import { Ring } from '../../../../components/ring';
import { mondayOf } from '../../../../domain/days';
import type { HealthData } from '../../../../domain/health-data';
import { formatNumber, formatShort } from '../../../../domain/numbers';
import type { RingKind } from '../../../../domain/prefs';
import { goalsOf, ringsOn } from '../../../../domain/targets';

type Props = { data: HealthData; today: string };

/** The ring keeps its color wherever it stands, so moving one never repaints the others. */
const tints: Record<RingKind, AppTint> = {
  steps: 'money',
  minutes: 'health',
  calories: 'drawify',
  plan: 'health',
  zone2: 'invest',
  intense: 'books',
  lifted: 'habits',
  swim: 'wallet',
  run: 'books',
  sleep: 'drawify',
  sauna: 'habits',
  'weigh-in': 'split',
};

/** "6,4k" fits a ring, "6.412" does not. */
const compact = (value: number) =>
  value >= 1000 ? `${formatNumber(value / 1000, 1)}k` : formatShort(value);

export function RingsCard({ data, today }: Props) {
  const rings = ringsOn(data, today, today);
  if (rings.length === 0) return null;
  const left = rings.filter((ring) => !ring.reached).length;
  return (
    <Card title="Daily rings" value={left === 0 ? 'All closed' : undefined} testID="health-rings">
      <View style={styles.rings}>
        {rings.map((ring) => (
          <Ring
            key={ring.kind}
            share={ring.share}
            value={ring.reached && ring.target === 1 ? '✓' : compact(ring.current)}
            title={ring.title}
            label={ring.label}
            tint={tints[ring.kind]}
            testID={`health-ring-${ring.kind}`}
          />
        ))}
      </View>
    </Card>
  );
}

export function GoalsCard({ data, today }: Props) {
  const goals = goalsOf(data, mondayOf(today), today);
  if (goals.length === 0) return null;
  return (
    <Card title="Weekly targets" testID="health-goals">
      {goals.map((goal) => (
        <ProgressBar
          key={goal.kind}
          title={goal.title}
          label={goal.label}
          share={goal.share}
          testID={`health-goal-${goal.kind}`}
        />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  rings: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    gap: Spacing.three,
  },
});
