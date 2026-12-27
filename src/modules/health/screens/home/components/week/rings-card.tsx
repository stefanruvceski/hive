import { StyleSheet, View } from 'react-native';

import type { AppTint } from '@/constants/theme';
import { Spacing } from '@/constants/theme';

import { Card } from '../../../../components/card';
import { ProgressBar } from '../../../../components/progress-bar';
import { Ring } from '../../../../components/ring';
import { mondayOf } from '../../../../domain/days';
import type { HealthData } from '../../../../domain/health-data';
import { formatExact, formatHours, formatNumber, formatShort } from '../../../../domain/numbers';
import { type RingKind, ringKinds } from '../../../../domain/prefs';
import { goalsOf, type Progress, ringsOn } from '../../../../domain/targets';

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

/** Rounded down: a ring that is still open never says it has reached its goal. */
const down = (value: number, decimals = 0) =>
  Math.floor(value * 10 ** decimals + 1e-6) / 10 ** decimals;

/** As the sleep and recovery cards write it: "5h 57m", never "6". */
const hours = (value: number) => formatHours(value * 3600);
const hoursOf = ({ current, target }: Pick<Amounts, 'current' | 'target'>) =>
  `${hours(current)} / ${hours(target)}`;

type Amounts = Progress<RingKind>;

/** What stands in the ring, what stands under its name, and what a screen reader says. */
function wordsOf(ring: Amounts): { value: string; amount: string; label: string } {
  const { kind, current, target, reached, label } = ring;
  if (kind === 'plan' || kind === 'weigh-in') {
    const amount = label === 'Rest day' ? label : reached ? 'Done' : 'Not yet';
    return { value: reached ? '✓' : '–', amount, label: amount };
  }
  if (kind === 'sleep') {
    const amount = hoursOf(ring);
    return { value: hours(current), amount, label: amount };
  }
  const { unit } = ringKinds[kind];
  const now = down(current, unit === 'km' ? 1 : 0);
  const both = `${formatShort(now)} / ${formatExact(target)}`;
  return {
    // "6,4k" fits a ring, "6.412" does not.
    value: now >= 1000 ? `${formatNumber(down(now / 1000, 1), 1)}k` : formatShort(now),
    // The name says "Steps" already.
    amount: kind === 'steps' ? both : `${both} ${unit}`,
    label: `${both} ${unit}`,
  };
}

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
            title={ring.title}
            {...wordsOf(ring)}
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
          label={goal.kind === 'sleep' ? hoursOf(goal) : goal.label}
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
    columnGap: Spacing.two,
    rowGap: Spacing.three,
  },
});
