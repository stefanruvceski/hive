// Which notifications Hive plans for the feeder. Pure. They are set whenever Hive runs and only say
// what is known then: Hive never knows whether the cat was fed.
import { toIsoDate } from '@/utils/format-date';
import { naturalList } from '@/utils/natural-list';

import type { Known } from './home-summary';
import { isPaused } from './home-summary';
import { readPlan } from './meal-plan';
import { averageADay, dayAfter, momentOf } from './meals';
import { endOf, type Override, overrideTime } from './overrides';
import type { Settings } from './settings';

export type Notice = { id: string; at: Date; title: string; body: string };

const MORNING = { hour: 9, minute: 0 };
/** What background checks get to put a meal back by themselves before Hive asks to be opened. */
const BACKGROUND_MS = 3 * 60 * 60_000;
/** Days ahead the "paused" reminder is planned; opening Hive renews it. */
const PAUSE_DAYS = 14;

/**
 * The day the feeder runs out by the user's own estimate; null without one. `byHand` are the
 * portions given by hand since it was filled.
 */
export function emptyOn(
  refill: Settings['refill'],
  plan: string | null,
  byHand: number,
): string | null {
  const meals = readPlan(plan);
  if (!refill || !meals) return null;
  const daily = averageADay(meals);
  if (daily === 0) return null;
  const days = Math.floor(Math.max(0, refill.portions - byHand) / daily);
  return dayAfter(refill.filledOn, days);
}

export function planNotices(input: {
  known: Known | null;
  settings: Settings;
  overrides: readonly Override[];
  /** Portions given by hand since the feeder was filled. */
  byHand: number;
  now: Date;
}): Notice[] {
  const { known, settings, overrides, byHand, now } = input;
  if (!known) return [];
  const cat = settings.petName || 'The cat';
  const today = toIsoDate(now);
  const notices: Notice[] = [];

  if (isPaused(settings.paused, known.plan)) {
    for (let day = 0; day <= PAUSE_DAYS; day += 1) {
      const date = dayAfter(today, day);
      notices.push({
        id: `feeder-paused-${date}`,
        at: momentOf(date, MORNING),
        title: 'The feeder is paused',
        body: `${cat} gets no scheduled food. Open Hive to resume.`,
      });
    }
  }

  // One reminder for all the changes due at the same moment.
  const over = new Map<number, { id: string; meals: Set<string> }>();
  for (const override of overrides) {
    const wait = settings.backgroundChecks ? BACKGROUND_MS : 0;
    // Right after it, and once more a few days later: a skipped meal is missed again in a week.
    const moments = [
      endOf(override).getTime() + wait,
      momentOf(dayAfter(override.date, 5), MORNING).getTime(),
    ];
    moments.forEach((at, index) => {
      const same = over.get(at) ?? {
        id: `feeder-change-${override.id}-${index}`,
        meals: new Set<string>(),
      };
      same.meals.add(overrideTime(override));
      over.set(at, same);
    });
  }
  for (const [at, { id, meals }] of over) {
    const one = meals.size === 1;
    notices.push({
      id,
      at: new Date(at),
      title: one ? 'A one-day change is over' : 'One-day changes are over',
      body: `Open Hive so the ${naturalList([...meals].sort())} ${one ? 'meal goes' : 'meals go'} back to normal.`,
    });
  }

  const empty = emptyOn(settings.refill, known.plan, byHand);
  if (empty !== null) {
    notices.push({
      id: `feeder-refill-${empty}`,
      at: momentOf(dayAfter(empty, -1), MORNING),
      title: 'Refill the feeder',
      body: 'By your estimate it is empty tomorrow. The feeder itself can’t tell.',
    });
  }
  return notices.filter(({ at }) => at > now).sort((a, b) => a.at.getTime() - b.at.getTime());
}
