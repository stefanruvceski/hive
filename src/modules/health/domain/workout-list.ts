import { countLabel } from '@/utils/plural';

import { monthName, monthOf } from './days';
import { type HealthData, isLogged, loggedOn } from './health-data';
import { formatDistance, formatMinutes, formatNumber } from './numbers';
import { doneExercises, sessionVolume } from './strength';
import { isStrengthType } from './types';

export type ListedWorkout = { id: string; date: string; title: string; about: string };

/** Everything ever done, watch and phone together, newest first. */
export function allWorkouts(data: HealthData): { title: string; data: ListedWorkout[] }[] {
  const rows: ListedWorkout[] = [
    ...data.sessions.filter(isLogged).map((session) => {
      const volume = sessionVolume(session);
      return {
        id: session.id,
        date: session.date,
        title: session.title,
        about: [
          countLabel(doneExercises(session).length, 'exercise'),
          volume > 0 ? `${formatNumber(volume)} kg` : null,
          session.saunaMinutes > 0 ? 'sauna' : null,
        ]
          .filter(Boolean)
          .join(', '),
      };
    }),
    // The watch's side of a workout logged here is the same workout.
    ...data.activities
      .filter(
        (activity) => !isStrengthType(activity.type) || loggedOn(data, activity.date).length === 0,
      )
      .map((activity) => ({
        id: activity.id,
        date: activity.date,
        title: activity.name,
        about: [
          formatMinutes(activity.seconds),
          activity.meters > 0 ? formatDistance(activity.meters) : null,
          activity.averageHr ? `${Math.round(activity.averageHr)} bpm` : null,
        ]
          .filter(Boolean)
          .join(', '),
      })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const months = new Map<string, ListedWorkout[]>();
  for (const row of rows) {
    const month = monthOf(row.date);
    const list = months.get(month);
    if (list) list.push(row);
    else months.set(month, [row]);
  }
  return [...months].map(([month, list]) => ({
    title: `${monthName(month)} ${month.slice(0, 4)}`,
    data: list,
  }));
}
