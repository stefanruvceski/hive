// What the four home-screen widgets say. Pure: plain texts, because a widget is drawn outside the
// app and can compute nothing. It changes only while Hive runs, so it may hang there for days: every
// time has its day, nothing is "next" or "in 2 h", and it always says when Hive looked last.
import { toIsoDate } from '@/utils/format-date';
import { formatTime } from '@/utils/time';

import { type DayOrder, weekdayNames, weekdayOf } from './day-order';
import { isPaused, type Known } from './home-summary';
import { type RawMeal, readPlan } from './meal-plan';
import { mealsOn, nextMeal, portionsLabel, portionsOf, timeOf } from './meals';
import type { Settings } from './settings';

export type WidgetLine = { time: string; portions: string };

export type FeederWidgetContent = {
  today: { title: string; lines: WidgetLine[]; note: string; asOf: string };
  /** `portions` go to the feed sheet, where the user confirms them. */
  feed: { title: string; line: string; portions: number };
  meals: { title: string; lines: WidgetLine[]; note: string; asOf: string; skip: string | null };
  status: { word: string; line: string };
};

const MOST_TODAY = 4;
const MOST_MEALS = 3;

/** "Mon 13:52" */
const dayAndTime = (at: Date) =>
  `${weekdayNames[weekdayOf(at)]} ${formatTime(at.getHours(), at.getMinutes())}`;

const line = (time: string, meal: RawMeal): WidgetLine => ({
  time,
  portions: portionsLabel(meal.portions),
});

/** The coming meals, one after the other. */
function comingMeals(plan: readonly RawMeal[], now: Date, order: DayOrder | null): WidgetLine[] {
  const lines: WidgetLine[] = [];
  let from = now;
  while (lines.length < MOST_MEALS) {
    const next = nextMeal(plan, from, order);
    if (!next) break;
    // Two meals at one time are both there; the next search starts after them.
    const same = mealsOn(plan, next.date, order).filter(
      (meal) => timeOf(meal) === timeOf(next.meal),
    );
    lines.push(...same.map((meal) => line(dayAndTime(next.at), meal)));
    from = next.at;
  }
  return lines.slice(0, MOST_MEALS);
}

export function feederWidgets(
  known: Known | null,
  settings: Pick<Settings, 'paused' | 'sizes'>,
  order: DayOrder | null,
  now: Date,
): FeederWidgetContent {
  const portions = settings.sizes.normal ?? 1;
  const feed = {
    title: 'Feed',
    line: settings.sizes.normal === null ? 'Choose how much' : `${portionsLabel(portions)}…`,
    portions,
  };
  if (!known) {
    const nothing = { lines: [], note: 'Connect your feeder in Hive', asOf: '' };
    return {
      today: { title: 'Feeder', ...nothing },
      feed: { ...feed, line: 'Connect your feeder' },
      meals: { title: 'Feeder', ...nothing, skip: null },
      status: { word: 'Not connected', line: 'Open Hive' },
    };
  }

  const plan = readPlan(known.plan);
  const paused = isPaused(settings.paused, known.plan);
  const looked = dayAndTime(new Date(known.readAt));
  const asOf = `as of ${looked}`;
  const word = paused
    ? 'Paused'
    : known.signIn
      ? 'Sign in again'
      : known.online
        ? 'Online'
        : 'Offline';
  const today = plan ? mealsOn(plan, toIsoDate(now), order) : [];
  const coming = plan ? comingMeals(plan, now, order) : [];
  const empty =
    plan === null
      ? 'Hive can’t read the schedule'
      : paused
        ? 'Paused: no scheduled food'
        : 'No meals';
  const more = today.length - MOST_TODAY;
  return {
    today: {
      title: `Meals on ${weekdayNames[weekdayOf(now)]} ${now.getDate()}.${now.getMonth() + 1}.`,
      lines: today.slice(0, MOST_TODAY).map((meal) => line(timeOf(meal), meal)),
      note:
        today.length === 0
          ? empty
          : `${more > 0 ? `+${more} more, ` : ''}${portionsLabel(portionsOf(today))} in all`,
      asOf,
    },
    feed,
    meals: {
      title: 'Coming meals',
      lines: coming,
      note: coming.length === 0 ? empty : '',
      asOf,
      // Skipping is for one weekday, so the product's day order has to be known.
      skip:
        order !== null && coming.length > 0 && known.online && !known.signIn ? 'Skip one…' : null,
    },
    status: { word, line: `Checked ${looked}` },
  };
}
