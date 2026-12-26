import { asc } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { searchableText, type SearchRow } from '@/utils/app-search';

import {
  healthActivities,
  healthCustomExercises,
  healthSessionExercises,
  healthSessions,
} from './schema';
import { listExercises } from '../domain/library-search';
import { muscleList } from '../exercises/catalog';

/** Exercises, logged workouts and what the watch recorded, for the search across apps. */
export function healthSearchRows(): SearchRow[] {
  const db = getDb();
  // Names only: the sets are most of Health's rows and nobody searches for them.
  const names = new Map<string, string[]>();
  for (const { sessionId, name } of db
    .select({ sessionId: healthSessionExercises.sessionId, name: healthSessionExercises.name })
    .from(healthSessionExercises)
    .orderBy(asc(healthSessionExercises.position))
    .all()) {
    const list = names.get(sessionId);
    if (list) list.push(name);
    else names.set(sessionId, [name]);
  }
  const sessions = db
    .select({
      id: healthSessions.id,
      title: healthSessions.title,
      date: healthSessions.date,
      note: healthSessions.note,
    })
    .from(healthSessions)
    .orderBy(asc(healthSessions.date), asc(healthSessions.startedAt))
    .all();
  return [
    ...listExercises(db.select().from(healthCustomExercises).all()).map((exercise): SearchRow => ({
      id: exercise.id,
      title: exercise.name,
      detail: 'Exercise',
      date: '',
      href: { pathname: '/health/exercise/[id]', params: { id: exercise.id } },
      text: searchableText([exercise.name, exercise.equipment, muscleList(exercise.main)]),
    })),
    ...sessions.map((session): SearchRow => ({
      id: session.id,
      title: session.title,
      detail: 'Workout',
      date: session.date,
      href: { pathname: '/health/day/[date]', params: { date: session.date } },
      text: searchableText([session.title, session.note, ...(names.get(session.id) ?? [])]),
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
