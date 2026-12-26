import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { StepButton } from '@/components/ui/step-button';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { Spacing } from '@/constants/theme';

import { Card } from '../../components/card';
import { HealthPage } from '../../components/health-page';
import { type Layout, orderedSections, trendSections, weekSections } from '../../domain/prefs';
import { useChangePrefs } from '../use-change-prefs';

/** Which cards the Week and Trends tabs show, and in what order. */
export function SectionsScreen() {
  const change = useChangePrefs();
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
              onChange={(edit) => change(({ week }) => ({ week: edit(week) }))}
            />
          ) : (
            <Sections
              all={trendSections}
              layout={prefs.trends}
              onChange={(edit) => change(({ trends }) => ({ trends: edit(trends) }))}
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
  /** Gives the layout as it is now, which can be newer than the one on the screen. */
  onChange: (edit: (layout: Layout<T>) => Layout<T>) => void;
}) {
  const order = orderedSections(layout, all);
  const move = (section: T, by: -1 | 1) =>
    onChange((now) => {
      const sections = orderedSections(now, all);
      const to = sections.indexOf(section) + by;
      if (to < 0) return now;
      const next = sections.filter((entry) => entry !== section);
      next.splice(to, 0, section);
      return { ...now, order: next };
    });
  const show = (section: T, visible: boolean) =>
    onChange((now) => {
      const hidden = now.hidden.filter((entry) => entry !== section);
      return {
        order: orderedSections(now, all),
        hidden: visible ? hidden : [...hidden, section],
      };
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
