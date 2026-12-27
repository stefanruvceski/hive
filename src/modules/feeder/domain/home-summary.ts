// What the feeder says on Home's Today section. Pure. It reads only what was known last.
import { toIsoDate } from '@/utils/format-date';
import type { HomeSummary } from '@/utils/home-summary';
import { formatTime } from '@/utils/time';

import { type DayOrder, longWeekdayNames, weekdayOf } from './day-order';
import { readPlan } from './meal-plan';
import { dayAfter, feedsAtAll, nextMeal, portionsLabel, timeOf } from './meals';
import type { Settings } from './settings';

export type Known = { online: boolean; plan: string | null; readAt: string; signIn: boolean };

/** Paused by Hive, and still so: turning a meal on in the Tuya app ends it too. */
export function isPaused(paused: Settings['paused'], plan: string | null): boolean {
  const meals = readPlan(plan);
  return paused !== null && meals !== null && !feedsAtAll(meals);
}

const OLD_MS = 24 * 60 * 60_000;

/** "13:52", or the day too when it was not today. */
export function readTime(readAt: string, now: Date): string {
  const at = new Date(readAt);
  const time = formatTime(at.getHours(), at.getMinutes());
  const date = toIsoDate(at);
  if (date === toIsoDate(now)) return time;
  return date === dayAfter(toIsoDate(now), -1)
    ? `yesterday ${time}`
    : `${at.getDate()}.${at.getMonth() + 1}. ${time}`;
}

export function feederHomeSummary(
  known: Known | null,
  paused: Settings['paused'],
  order: DayOrder | null,
  now: Date,
): HomeSummary {
  const say = (headline: string, body: string, caption?: string, figure = false): HomeSummary => ({
    kind: 'message',
    ...(caption ? { caption } : {}),
    headline,
    ...(figure ? { figure } : {}),
    body,
    label: [caption, headline, body].filter(Boolean).join(', '),
  });
  if (!known) return say('Not connected', 'Connect your feeder');
  if (isPaused(paused, known.plan)) return say('Paused', 'No scheduled food');
  if (known.signIn) return say('Sign in again', 'Hive can’t see the feeder');
  if (!known.online) return say('Offline', `Checked ${readTime(known.readAt, now)}`);
  const plan = readPlan(known.plan);
  if (plan === null) return say('No schedule', 'Hive can’t read it');
  const next = nextMeal(plan, now, order);
  if (!next) return say('No meal is on', 'No scheduled food');
  const today = toIsoDate(now);
  const day =
    next.date === today
      ? null
      : next.date === dayAfter(today)
        ? 'Tomorrow'
        : (longWeekdayNames[weekdayOf(next.at)] ?? null);
  const old = now.getTime() - Date.parse(known.readAt) > OLD_MS;
  const parts = [
    day,
    portionsLabel(next.meal.portions),
    old ? `as of ${readTime(known.readAt, now)}` : null,
  ];
  return say(timeOf(next.meal), parts.filter(Boolean).join(', '), 'Next meal', true);
}
