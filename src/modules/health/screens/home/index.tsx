import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { QueryGate } from '@/components/ui/query-gate';
import { Wallpaper } from '@/components/ui/wallpaper';
import { firstParam } from '@/utils/route-params';

import { BodyTab } from './components/body';
import { type HealthTab, healthTabs, TabBar } from './components/tab-bar';
import { TrainTab } from './components/train';
import { TrendsTab } from './components/trends';
import { WeekTab } from './components/week';
import { useHealthData } from '../../data/health-queries';
import type { HealthData } from '../../domain/health-data';

const isTab = (value: string | undefined): value is HealthTab =>
  healthTabs.some((tab) => tab.id === value);

/** Health's entry screen: the week, training, trends and the body, one tab each. */
export function HealthHome() {
  const { tab: wanted } = useLocalSearchParams();
  const asked = firstParam(wanted);
  const [tab, setTab] = useState<HealthTab>(isTab(asked) ? asked : 'week');
  // A tab that was opened stays, with its place in the list and what was typed in it.
  const [opened, setOpened] = useState<readonly HealthTab[]>([tab]);
  const query = useHealthData();

  const select = (next: HealthTab) => {
    setTab(next);
    if (!opened.includes(next)) setOpened([...opened, next]);
  };

  return (
    <Wallpaper style={styles.fill} testID="health-screen">
      <SafeAreaView edges={['top', 'right', 'left']} style={styles.fill}>
        <View style={styles.fill}>
          <QueryGate queries={[query]} id="health">
            {query.data
              ? opened.map((id) => (
                  <View
                    key={id}
                    style={[styles.fill, id !== tab && styles.hidden]}
                    aria-hidden={id !== tab}>
                    <Tab id={id} data={query.data} active={id === tab} />
                  </View>
                ))
              : null}
          </QueryGate>
        </View>
        <TabBar tab={tab} onSelect={select} />
      </SafeAreaView>
    </Wallpaper>
  );
}

function Tab({ id, data, active }: { id: HealthTab; data: HealthData; active: boolean }) {
  if (id === 'week') return <WeekTab data={data} active={active} />;
  if (id === 'train') return <TrainTab data={data} />;
  if (id === 'trends') return <TrendsTab data={data} />;
  return <BodyTab data={data} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
});
