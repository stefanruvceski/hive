import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { StepButton } from '@/components/ui/step-button';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Spacing } from '@/constants/theme';

import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { useSetPrefs } from '../../data/health-queries';
import { type Layout, orderedSections, trendSections, weekSections } from '../../domain/prefs';

/** Which cards the Week and Trends tabs show, and in what order. */
export function SectionsScreen() {
  const set = useSetPrefs();
  const [tab, setTab] = useState<'week' | 'trends'>('week');
  return (
    <HealthPage id="health-sections" title="Sections">
      {({ prefs }) => (
        <>
          <SegmentedControl
            label="Which tab"
            options={[
              { value: 'week', label: 'Week' },
              { value: 'trends', label: 'Trends' },
            ]}
            value={tab}
            onChange={setTab}
            testID="health-sections-tab"
          />
          {tab === 'week' ? (
            <Sections
              all={weekSections}
              layout={prefs.week}
              onChange={(week) => set.mutate({ week })}
            />
          ) : (
            <Sections
              all={trendSections}
              layout={prefs.trends}
              onChange={(trends) => set.mutate({ trends })}
            />
          )}
        </>
      )}
    </HealthPage>
  );
}

function Sections<T extends string>({
  all,
  layout,
  onChange,
}: {
  all: Record<T, string>;
  layout: Layout<T>;
  onChange: (layout: Layout<T>) => void;
}) {
  const order = orderedSections(layout, all);
  const move = (section: T, by: -1 | 1) => {
    const from = order.indexOf(section);
    const next = order.filter((entry) => entry !== section);
    next.splice(from + by, 0, section);
    onChange({ ...layout, order: next });
  };
  const show = (section: T, visible: boolean) =>
    onChange({
      order,
      hidden: visible
        ? layout.hidden.filter((entry) => entry !== section)
        : [...layout.hidden, section],
    });
  return (
    <Card testID="health-sections-list">
      {order.map((section, index) => (
        <View key={section} style={styles.row}>
          <ThemedText type="segment" style={styles.name}>
            {all[section]}
          </ThemedText>
          <StepButton
            label={`Move ${all[section]} up`}
            glyph="↑"
            disabled={index === 0}
            onPress={() => move(section, -1)}
            testID={`health-section-${section}-up`}
          />
          <StepButton
            label={`Move ${all[section]} down`}
            glyph="↓"
            disabled={index === order.length - 1}
            onPress={() => move(section, 1)}
            testID={`health-section-${section}-down`}
          />
          <ToggleSwitch
            label={`Show ${all[section]}`}
            value={!layout.hidden.includes(section)}
            onValueChange={(on) => show(section, on)}
            testID={`health-section-${section}-on`}
          />
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  name: { flex: 1 },
});
