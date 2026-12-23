import { getDb } from '@/lib/db/client';
import { searchableText, type SearchRow } from '@/utils/app-search';

import { healthActivities, healthCustomExercises } from './schema';
import { readSessions } from './session-store';
import { listExercises } from '../domain/library-search';
import { muscleList } from '../exercises/catalog';

/** Exercises, logged workouts and what the watch recorded, for the search across apps. */
export function healthSearchRows(): SearchRow[] {
  const db = getDb();
  return [
    ...listExercises(db.select().from(healthCustomExercises).all()).map((exercise): SearchRow => ({
      id: exercise.id,
      title: exercise.name,
      detail: 'Exercise',
      date: '',
      href: { pathname: '/health/exercise/[id]', params: { id: exercise.id } },
      text: searchableText([exercise.name, exercise.equipment, muscleList(exercise.main)]),
    })),
    ...readSessions().map((session): SearchRow => ({
      id: session.id,
      title: session.title,
      detail: 'Workout',
      date: session.date,
      href: { pathname: '/health/day/[date]', params: { date: session.date } },
      text: searchableText([
        session.title,
        session.note,
        ...session.exercises.map((exercise) => exercise.name),
      ]),
    })),
    ...db
      .select()
      .from(healthActivities)
      .all()
      .map((activity): SearchRow => ({
        id: activity.id,
        title: activity.name,
        detail: 'From the watch',
        date: activity.date,
        href: { pathname: '/health/day/[date]', params: { date: activity.date } },
        text: searchableText([activity.name, activity.type]),
      })),
  ];
}
