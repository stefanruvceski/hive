import type { HomeSummary } from '@/utils/home-summary';

import { analyzeDay, analyzeWeek } from './analysis';
import { mondayOf } from './days';
import type { HealthData } from './health-data';
import { recoveryOn } from './recovery';
import { ringsOn } from './targets';
import { isRest } from './types';

const readiness = { good: 'Recovered', normal: 'Normal recovery', low: 'Low recovery' };

/** What Home says about today: the workout, the week, and a ring for the week's plan. */
export function homeSummary(data: HealthData, today: string): HomeSummary {
  const day = analyzeDay(data, today, today);
  const { done, planned } = analyzeWeek(data, mondayOf(today), today).summary;
  const recovery = recoveryOn(data, today);
  const headline = day.plan?.title ?? 'Rest';
  const state =
    day.status === 'done'
      ? 'Done'
      : day.plan && !isRest(day.plan.kind)
        ? `At ${day.plan.time}`
        : 'Rest day';
  const closed = ringsOn(data, today, today).filter((ring) => ring.reached).length;
  const body = [
    state,
    recovery ? readiness[recovery.readiness] : null,
    closed > 0 ? `${closed} ${closed === 1 ? 'ring' : 'rings'} closed` : null,
  ]
    .filter(Boolean)
    .join(', ');
  return {
    kind: 'message',
    caption: 'Today',
    headline,
    body,
    label: `${headline}, ${body}, ${done} of ${planned} workouts this week`,
    ring: { share: planned === 0 ? 0 : done / planned, text: `${done}/${planned}` },
  };
}
