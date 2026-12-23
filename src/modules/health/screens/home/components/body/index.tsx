import { ThemedText } from '@/components/themed-text';
import { useToday } from '@/hooks/use-today';

import { WeightCard } from './weight-card';
import { Card } from '../../../../components/card';
import { SleepCard } from '../../../../components/sleep-card';
import { Stat, Stats } from '../../../../components/stat';
import type { HealthData } from '../../../../domain/health-data';
import { formatShort, formatSpan } from '../../../../domain/numbers';
import { recoveryOn } from '../../../../domain/recovery';
import { bedtimeSpread, regularity, sleepDebt } from '../../../../domain/sleep';
import { openConnections } from '../../../links';
import { TabPage } from '../tab-page';
import { RecoveryCard } from '../week/recovery-card';

/** Recovery, sleep and weight. */
export function BodyTab({ data }: { data: HealthData }) {
  const today = useToday();
  const nothing = !recoveryOn(data, today) && data.wellness.length === 0;
  return (
    <TabPage title="Body" testID="health-body">
      {nothing ? (
        <Card
          title="Bring in your sleep and heart rate"
          about="Connect intervals.icu or Health Connect, and each morning Health tells you how ready you are to train."
          onPress={openConnections}
          testID="health-connect-card"
        />
      ) : (
        <>
          <RecoveryCard data={data} today={today} />
          <SleepCard data={data} today={today} details />
          <HabitsOfSleep data={data} today={today} />
        </>
      )}
      <WeightCard data={data} today={today} />
    </TabPage>
  );
}

function HabitsOfSleep({ data, today }: { data: HealthData; today: string }) {
  if (data.nights.length < 4) return null;
  const { sleepHours } = data.prefs.targets;
  const debt = sleepDebt(data.nights, today, sleepHours);
  const spread = bedtimeSpread(data.nights, today);
  const regular = regularity(data.nights, today);
  return (
    <Card title="Sleep over the week" testID="health-sleep-week">
      <Stats>
        <Stat
          label="Sleep debt"
          value={debt === 0 ? 'None' : formatSpan(debt)}
          note={`target ${formatShort(sleepHours)} h a night`}
        />
        {spread === null ? null : (
          <Stat label="Bedtime varies" value={formatSpan(spread)} note="under 30m is steady" />
        )}
        {regular === null ? null : (
          <Stat label="Regularity" value={String(regular)} note="100 is every day the same" />
        )}
      </Stats>
      <ThemedText type="footnote">
        The same bedtime every day does as much for you as an extra hour.
      </ThemedText>
    </Card>
  );
}
