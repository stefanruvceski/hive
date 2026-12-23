// What goes on the picture of a day. Pure.
import type { DayResult } from './analysis';
import { dateShort, dayLong } from './days';
import { isLogged } from './health-data';
import { formatDistance, formatDuration, formatKg, formatNumber } from './numbers';
import { doneExercises, repsAtTop, sessionSets, sessionVolume, topKg } from './strength';
import { type Activity, isRun, isSwim, pacePer100, pacePerKm } from './types';

export type ShareContent = {
  over: string;
  title: string;
  numbers: { label: string; value: string }[];
  /** Strength: what was lifted. */
  lines: { name: string; amount: string }[];
  zoneSeconds: readonly number[];
  /** The workout whose route can be drawn. */
  activityId: string | null;
};

function activityNumbers(activity: Activity): ShareContent['numbers'] {
  const pace = isRun(activity.type)
    ? pacePerKm(activity)
    : isSwim(activity.type)
      ? pacePer100(activity)
      : null;
  return [
    ...(activity.meters > 0 ? [{ label: 'Distance', value: formatDistance(activity.meters) }] : []),
    { label: 'Time', value: formatDuration(activity.seconds) },
    ...(pace
      ? [{ label: isRun(activity.type) ? 'Pace /km' : 'Pace /100 m', value: formatDuration(pace) }]
      : []),
    ...(activity.averageHr
      ? [{ label: 'Avg HR', value: String(Math.round(activity.averageHr)) }]
      : []),
  ].slice(0, 4);
}

const MAX_LINES = 8;

/** Null for a day with nothing to show. */
export function shareContent(day: DayResult): ShareContent | null {
  const over = `${dayLong(day.date)}, ${dateShort(day.date)} ${day.date.slice(0, 4)}`;
  const watch = day.matched[0] ?? day.extra[0];
  const session = day.session && isLogged(day.session) ? day.session : null;
  const zoneSeconds = watch?.details.zoneSeconds ?? [];
  if (session) {
    const exercises = doneExercises(session);
    const lines = exercises.slice(0, MAX_LINES).map((exercise) => {
      const kg = topKg(exercise);
      const reps = repsAtTop(exercise);
      const amount = exercise.timed ? formatDuration(reps) : String(reps);
      return { name: exercise.name, amount: `${kg > 0 ? `${formatKg(kg)} × ` : ''}${amount}` };
    });
    const more = exercises.length - MAX_LINES;
    const volume = sessionVolume(session);
    return {
      over,
      title: session.title,
      numbers: [
        ...(volume > 0 ? [{ label: 'Lifted', value: `${formatNumber(volume)} kg` }] : []),
        { label: 'Sets', value: String(sessionSets(session)) },
        ...(watch ? [{ label: 'Time', value: formatDuration(watch.seconds) }] : []),
        ...(session.saunaMinutes > 0
          ? [{ label: 'Sauna', value: `${session.saunaMinutes} min` }]
          : []),
      ],
      lines: more > 0 ? [...lines, { name: `and ${more} more`, amount: '' }] : lines,
      zoneSeconds,
      activityId: null,
    };
  }
  if (!watch) return null;
  return {
    over,
    title: day.matched.includes(watch) ? (day.plan?.title ?? watch.name) : watch.name,
    numbers: activityNumbers(watch),
    lines: [],
    zoneSeconds,
    activityId: watch.id,
  };
}
