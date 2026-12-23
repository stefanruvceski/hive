// Reading and writing strength workouts: a workout, its exercises and their sets as one value.
import { and, asc, eq, gte, inArray } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';

import { healthSessionExercises, healthSessions, healthSets } from './schema';
import type { Session, SessionExercise, SetEntry } from '../domain/types';

type Database = Pick<ReturnType<typeof getDb>, 'insert' | 'delete' | 'select' | 'update'>;

function assemble(
  sessions: (typeof healthSessions.$inferSelect)[],
  exercises: (typeof healthSessionExercises.$inferSelect)[],
  sets: (typeof healthSets.$inferSelect)[],
): Session[] {
  const setsOf = new Map<string, SetEntry[]>();
  for (const { exerciseRowId, position: _position, ...set } of sets) {
    const list = setsOf.get(exerciseRowId);
    if (list) list.push(set);
    else setsOf.set(exerciseRowId, [set]);
  }
  const exercisesOf = new Map<string, SessionExercise[]>();
  for (const { sessionId, position: _position, ...exercise } of exercises) {
    const entry = { ...exercise, sets: setsOf.get(exercise.id) ?? [] };
    const list = exercisesOf.get(sessionId);
    if (list) list.push(entry);
    else exercisesOf.set(sessionId, [entry]);
  }
  return sessions.map(({ sharedAt: _sharedAt, ...session }) => ({
    ...session,
    exercises: exercisesOf.get(session.id) ?? [],
  }));
}

/** Every workout since a day (or ever), oldest first. */
export function readSessions(since = ''): Session[] {
  const db = getDb();
  const sessions = db
    .select({ id: healthSessions.id })
    .from(healthSessions)
    .where(gte(healthSessions.date, since));
  const exercises = db
    .select({ id: healthSessionExercises.id })
    .from(healthSessionExercises)
    .where(inArray(healthSessionExercises.sessionId, sessions));
  return assemble(
    db
      .select()
      .from(healthSessions)
      .where(gte(healthSessions.date, since))
      .orderBy(asc(healthSessions.date), asc(healthSessions.startedAt))
      .all(),
    db
      .select()
      .from(healthSessionExercises)
      .where(since ? inArray(healthSessionExercises.sessionId, sessions) : undefined)
      .orderBy(asc(healthSessionExercises.position))
      .all(),
    db
      .select()
      .from(healthSets)
      .where(since ? inArray(healthSets.exerciseRowId, exercises) : undefined)
      .orderBy(asc(healthSets.position))
      .all(),
  );
}

export function readSession(id: string): Session | null {
  const db = getDb();
  const session = db.select().from(healthSessions).where(eq(healthSessions.id, id)).get();
  if (!session) return null;
  const exercises = db
    .select()
    .from(healthSessionExercises)
    .where(eq(healthSessionExercises.sessionId, id))
    .orderBy(asc(healthSessionExercises.position))
    .all();
  const sets = db
    .select()
    .from(healthSets)
    .where(
      inArray(
        healthSets.exerciseRowId,
        exercises.map((exercise) => exercise.id),
      ),
    )
    .orderBy(asc(healthSets.position))
    .all();
  return assemble([session], exercises, sets)[0] ?? null;
}

/** Stores the workout as it is now, whatever was there before. */
export function putSession(db: Database, session: Session): void {
  const { exercises, ...row } = session;
  db.insert(healthSessions)
    .values(row)
    .onConflictDoUpdate({ target: healthSessions.id, set: row })
    .run();
  db.delete(healthSessionExercises).where(eq(healthSessionExercises.sessionId, session.id)).run();
  if (exercises.length === 0) return;
  db.insert(healthSessionExercises)
    .values(
      exercises.map(({ sets: _sets, ...exercise }, position) => ({
        ...exercise,
        sessionId: session.id,
        position,
      })),
    )
    .run();
  const sets = exercises.flatMap((exercise) =>
    exercise.sets.map((set, position) => ({ ...set, exerciseRowId: exercise.id, position })),
  );
  if (sets.length > 0) db.insert(healthSets).values(sets).run();
}

/** The workout of a day that is still going on. */
export const openSessionOn = (date: string): string | null =>
  getDb()
    .select({ id: healthSessions.id })
    .from(healthSessions)
    .where(and(eq(healthSessions.date, date), eq(healthSessions.finished, false)))
    .get()?.id ?? null;
