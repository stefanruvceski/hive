import type { ReactNode } from 'react';
import { useState } from 'react';

import { SegmentedControl } from '@/components/ui/segmented-control';
import { useToday } from '@/hooks/use-today';

import { BadgesCard } from './badges-card';
import { MonthCard } from './month-card';
import { StrengthCard } from './strength-card';
import { recoveryChart, stagesChart, weekChart, weightChart } from './trend-charts';
import { Card } from '../../../../components/card';
import type { HealthData } from '../../../../domain/health-data';
import { formatDuration } from '../../../../domain/numbers';
import { type TrendSection, trendSections, visibleSections } from '../../../../domain/prefs';
import { openYear } from '../../../links';
import { TabPage } from '../tab-page';

const ranges = [
  { value: '12', label: '3 months' },
  { value: '26', label: '6 months' },
  { value: '52', label: 'Year' },
] as const;

/** The longer view: the month, badges, and one chart for each thing worth following. */
export function TrendsTab({ data }: { data: HealthData }) {
  const today = useToday();
  const [range, setRange] = useState<(typeof ranges)[number]['value']>('12');
  const weeks = Number(range);
  const base = { data, today, weeks };
  const percent = (value: number) => `${Math.round(value)}%`;
  const bpm = (value: number) => `${Math.round(value)} bpm`;

  const sections: Record<TrendSection, () => ReactNode> = {
    month: () => <MonthCard key="month" data={data} today={today} />,
    challenges: () => <BadgesCard key="challenges" data={data} today={today} />,
    year: () => (
      <Card
        key="year"
        title={`Your ${today.slice(0, 4)}`}
        about="Workouts, distances, records and your best month."
        onPress={openYear}
        testID="health-year-card"
      />
    ),
    strength: () => <StrengthCard key="strength" data={data} />,
    time: () =>
      weekChart({
        ...base,
        id: 'time',
        title: 'Training time',
        kind: 'bar',
        tint: 'health',
        value: (week) => week.minutes,
        format: (value) => `${Math.round(value)} min`,
      }),
    compliance: () =>
      weekChart({
        ...base,
        id: 'compliance',
        title: 'Planned workouts done',
        kind: 'bar',
        tint: 'habits',
        value: (week) => week.compliance,
        format: percent,
      }),
    swimPace: () =>
      weekChart({
        ...base,
        id: 'swim-pace',
        title: 'Easy swim pace',
        kind: 'line',
        tint: 'wallet',
        flip: true,
        value: (week) => week.easySwimPace,
        format: (value) => `${formatDuration(value)} /100 m`,
      }),
    swimMax: () =>
      weekChart({
        ...base,
        id: 'swim-max',
        title: 'Intense swim, highest HR',
        kind: 'line',
        tint: 'wallet',
        value: (week) => week.intenseMaxHr,
        format: bpm,
      }),
    runPace: () =>
      weekChart({
        ...base,
        id: 'run-pace',
        title: 'Run pace',
        kind: 'line',
        tint: 'books',
        flip: true,
        value: (week) => week.runPace,
        format: (value) => `${formatDuration(value)} /km`,
      }),
    runHr: () =>
      weekChart({
        ...base,
        id: 'run-hr',
        title: 'Run heart rate',
        kind: 'line',
        tint: 'books',
        value: (week) => week.runHr,
        format: bpm,
      }),
    hrv: () =>
      recoveryChart({
        ...base,
        field: 'hrv',
        title: 'HRV',
        tint: 'money',
        format: (value) => `${Math.round(value)} ms`,
      }),
    sleep: () =>
      recoveryChart({
        ...base,
        field: 'sleepSeconds',
        title: 'Sleep',
        tint: 'drawify',
        format: (value) => `${Math.floor(value / 3600)}h ${Math.round((value % 3600) / 60)}m`,
        goal: { value: data.prefs.targets.sleepHours * 3600, label: 'target' },
      }),
    stages: () => stagesChart(base),
    restingHr: () =>
      recoveryChart({
        ...base,
        field: 'restingHr',
        title: 'Resting heart rate',
        tint: 'health',
        format: bpm,
      }),
    weight: () => weightChart(base),
  };

  return (
    <TabPage title="Trends" testID="health-trends">
      <SegmentedControl
        label="How far back"
        options={ranges}
        value={range}
        onChange={setRange}
        testID="health-range"
      />
      {visibleSections(data.prefs.trends, trendSections).map((section) => sections[section]())}
    </TabPage>
  );
}
