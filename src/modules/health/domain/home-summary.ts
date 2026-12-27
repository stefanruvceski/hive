import type { HomeSummary } from '@/utils/home-summary';

import { analyzeDay, analyzeWeek } from './analysis';
import { mondayOf } from './days';
import type { HealthData } from './health-data';
import { recoveryOn } from './recovery';
import { ringsOn } from './targets';
import { isRest } from './types';

const readiness = { good: 'Recovered', normal: 'Normal recovery', low: 'Low recovery' };

/**
 * What Home says about today: when (or that it is done) above the workout's name, recovery and the
 * closed rings under it, and a ring for the week's plan.
 */
export function homeSummary(data: HealthData, today: string): HomeSummary {
  const day = analyzeDay(data, today, today);
  const { done, planned } = analyzeWeek(data, mondayOf(today), today).summary;
  const recovery = recoveryOn(data, today);
  const headline = day.plan?.title ?? 'Rest';
  // The time of a workout that is still ahead today; a rest day has none.
  const time = day.status !== 'done' && day.plan && !isRest(day.plan.kind) ? day.plan.time : null;
  const state = day.status === 'done' ? 'Done' : time ? `At ${time}` : 'Rest day';
  const when = day.status === 'done' ? 'Done' : time;
  const closed = ringsOn(data, today, today).filter((ring) => ring.reached).length;
  const facts = [
    recovery ? readiness[recovery.readiness] : null,
    closed > 0 ? `${closed} ${closed === 1 ? 'ring' : 'rings'} closed` : null,
  ].filter(Boolean);
  return {
    kind: 'message',
    caption: when ? `Today · ${when}` : 'Today',
    headline,
    // A rest day says so, unless the name already does.
    body: (when || headline === 'Rest' ? facts : ['Rest day', ...facts]).join(', '),
    label: `${[headline, state, ...facts].join(', ')}, ${done} of ${planned} workouts this week`,
    ring: { share: planned === 0 ? 0 : done / planned, text: `${done}/${planned}` },
  };
}
