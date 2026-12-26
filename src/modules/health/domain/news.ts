// What is new after a sync: shown once at the top of the Week tab, until dismissed.
import { analyzeDay, verdictFor } from './analysis';
import { addDays, mondayOf, monthOf } from './days';
import type { HealthData } from './health-data';
import { formatDistance, formatDuration, present } from './numbers';
import { isAverage, type NewsKind, newsOn } from './prefs';
import { badges, challenges } from './progress';
import { recoveryOn } from './recovery';
import { allClosed, goalsOf, ringsOn } from './targets';
import { type Activity, isRun, isSwim, pacePer100, pacePerKm } from './types';

export type NewsItem = {
  /** Unique for ever: dismissing it is remembered by this. */
  id: string;
  kind: NewsKind;
  title: string;
  text: string;
  /** The day it is about. */
  date: string;
};

/** The fastest run (3 km and up) or swim (1 km and up) in 90 days, with three others to beat. */
export function personalBest(data: HealthData, activity: Activity): string | null {
  const run = isRun(activity.type);
  if (!run && !isSwim(activity.type)) return null;
  const least = run ? 3000 : 1000;
  const paceOf = run ? pacePerKm : pacePer100;
  const pace = paceOf(activity);
  if (pace === null || activity.meters < least) return null;
  const since = addDays(activity.date, -90);
  const others = present(
    data.activities
      .filter(
        (other) =>
          other.id !== activity.id &&
          (run ? isRun(other.type) : isSwim(other.type)) &&
          other.meters >= least &&
          other.date >= since &&
          other.date <= activity.date,
      )
      .map(paceOf),
  );
  if (others.length < 3 || pace >= Math.min(...others)) return null;
  return `Fastest ${run ? 'run' : 'swim'} in 90 days: ${formatDuration(pace)}${run ? '/km' : '/100 m'} over ${formatDistance(activity.meters)}.`;
}

export function newsFor(data: HealthData, today: string): NewsItem[] {
  const items: NewsItem[] = [];
  const add = (kind: NewsKind, key: string, title: string, text: string, date = today) => {
    if (newsOn(data.prefs, kind)) items.push({ id: `${kind}:${key}`, kind, title, text, date });
  };
  const recovery = recoveryOn(data, today);
  if (recovery?.readiness === 'low') add('low-recovery', today, 'Recovery is low', recovery.reason);

  for (const activity of data.activities.filter((a) => a.date >= addDays(today, -1)).slice(-3)) {
    const day = analyzeDay(data, activity.date, today);
    // The verdict is about the day's first one; a second recording must not repeat it as its own.
    const verdict = day.matched[0] === activity ? verdictFor(data, day) : null;
    if (verdict) {
      const title = day.plan?.title ?? activity.name;
      const { headline, lines } = verdict;
      // A strength day is simply done; what it came to is in the first line.
      const text = headline === 'Done' ? (lines[0] ?? headline) : headline;
      add('workout-done', activity.id, title, text, activity.date);
    }
    const best = personalBest(data, activity);
    if (best) add('personal-best', activity.id, 'Personal best', best, activity.date);
  }

  const rings = ringsOn(data, today, today);
  if (allClosed(rings)) {
    add('rings-closed', today, 'All rings closed', rings.map((ring) => ring.label).join(' · '));
  }
  const monday = mondayOf(today);
  // Until it is over, a day without a workout is not a rest day yet.
  const settled = goalsOf(data, monday, addDays(today, -1));
  for (const [index, now] of goalsOf(data, monday, today).entries()) {
    const goal = now.kind === 'rest' ? (settled[index] ?? now) : now;
    if (!goal.reached || isAverage(goal.kind)) continue;
    const title = goal.kind === 'plan' ? 'Week plan done' : `${goal.title}: target reached`;
    add('target-hit', `${monday}:${goal.kind}`, title, `${goal.label} this week.`);
  }
  for (const badge of badges(data, today)) {
    if (badge.earnedOn === null || badge.earnedOn < addDays(today, -2)) continue;
    add(
      'badge',
      badge.id,
      `${badge.emoji} ${badge.title}`,
      `${badge.about}: done.`,
      badge.earnedOn,
    );
  }
  for (const challenge of challenges(data, today)) {
    if (!challenge.done) continue;
    add(
      'badge',
      `${monthOf(today)}:${challenge.id}`,
      'Challenge done',
      `${challenge.title} this month.`,
    );
  }
  return items;
}
