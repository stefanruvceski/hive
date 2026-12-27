import type { ReactNode } from 'react';

import { useToday } from '@/hooks/use-today';

import { CoachCard } from './coach-card';
import { CompareCard, InsightsCard } from './compare-card';
import { NewsCard } from './news-card';
import { PlanCard } from './plan-card';
import { RecoveryCard } from './recovery-card';
import { GoalsCard, RingsCard } from './rings-card';
import { TodayCard } from './today-card';
import { WeekStrip } from './week-strip';
import { WelcomeCard } from './welcome-card';
import { SleepCard } from '../../../../components/sleep-card';
import { dateShort, dayLong, mondayOf } from '../../../../domain/days';
import { planFor, type HealthData } from '../../../../domain/health-data';
import { visibleSections, type WeekSection, weekSections } from '../../../../domain/prefs';
import { TabPage } from '../tab-page';
import { UnfinishedTimer } from '../unfinished-timer';

/** Today first, then the week around it, in the order the user chose. */
export function WeekTab({ data, active }: { data: HealthData; active: boolean }) {
  const today = useToday();
  const props = { data, today };
  const sections: Record<WeekSection, ReactNode> = {
    news: <NewsCard key="news" {...props} />,
    today: <TodayCard key="today" {...props} active={active} />,
    rings: <RingsCard key="rings" {...props} />,
    recovery: <RecoveryCard key="recovery" {...props} canSwap />,
    coachDay: <CoachCard key="coachDay" {...props} kind="day" date={today} />,
    week: <PlanCard key="week" {...props} />,
    goals: <GoalsCard key="goals" {...props} />,
    coachWeek: <CoachCard key="coachWeek" {...props} kind="week" date={mondayOf(today)} />,
    sleep: <SleepCard key="sleep" {...props} hideEmpty />,
    compare: <CompareCard key="compare" {...props} />,
    insights: <InsightsCard key="insights" {...props} />,
  };
  return (
    <TabPage
      over={`${dayLong(today)}, ${dateShort(today)}`}
      title={planFor(data, today)?.title ?? 'Rest'}
      testID="health-week">
      <WeekStrip {...props} />
      <UnfinishedTimer />
      {data.startedOn === null ? <WelcomeCard /> : null}
      {visibleSections(data.prefs.week, weekSections).map((section) => sections[section])}
    </TabPage>
  );
}
