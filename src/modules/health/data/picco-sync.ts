// Leaves the next workout for the Picco and takes what was done on it. Runs on its own (startup-sync.tsx).
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { readPiccoBox, swapPiccoLetters } from '@/lib/picco-box';
import { newId } from '@/utils/ids';

import { readHealth } from './health-queries';
import { healthCustomExercises, healthPrefs, healthSessions } from './schema';
import { putSession } from './session-store';
import { addDays } from '../domain/days';
import { listExercises } from '../domain/library-search';
import { piccoLetter, readPiccoLog, sessionFromPicco } from '../domain/picco-letters';
import { nextPocketWorkout } from '../domain/pocket-book';
import type { Session } from '../domain/types';

/** Enough to know what was lifted last time. */
const DAYS = 120;
/** The workouts in the Picco's last letter, all of them in Health by now, or deleted there. */
const TAKEN = 'piccoTaken';

function readTaken(): string[] {
  const row = getDb().select().from(healthPrefs).where(eq(healthPrefs.key, TAKEN)).get();
  return Array.isArray(row?.value) ? row.value.filter((id) => typeof id === 'string') : [];
}

function letterFor(today: string, taken: readonly string[]): string {
  const data = readHealth(addDays(today, -DAYS));
  const listed = listExercises(getDb().select().from(healthCustomExercises).all());
  const next = nextPocketWorkout(data, today, listed, today);
  // One that is going on here is finished here.
  const isGoing = next && data.sessionsOn.get(next.date)?.some((session) => !session.finished);
  return piccoLetter(data, isGoing ? null : next, taken, -new Date().getTimezoneOffset());
}

/** Keeps what is new, and remembers what the letter had: what is deleted here later stays deleted. */
function takeOver(log: string, taken: readonly string[]): Session[] {
  const workouts = readPiccoLog(log);
  if (!workouts) return [];
  const came = workouts
    .filter(({ id }) => !taken.includes(id))
    .map((workout) => sessionFromPicco(workout, newId));
  const ids = workouts.map(({ id }) => id);
  if (came.length === 0 && ids.length === taken.length) return [];
  getDb().transaction((tx) => {
    for (const session of came) {
      const known = tx
        .select({ id: healthSessions.id })
        .from(healthSessions)
        .where(eq(healthSessions.id, session.id))
        .get();
      if (!known) putSession(tx, session);
    }
    tx.insert(healthPrefs)
      .values({ key: TAKEN, value: ids })
      .onConflictDoUpdate({ target: healthPrefs.key, set: { value: ids } })
      .run();
  });
  return came;
}

/** The workouts that came. Without a connected Picco nothing happens. */
export async function swapWithPicco(today: string): Promise<Session[]> {
  const box = await readPiccoBox();
  if (!box) return [];
  const taken = readTaken();
  const log = await swapPiccoLetters(box, letterFor(today, taken));
  const came = log === null ? [] : takeOver(log, taken);
  // What was just done changes what is next, and the Picco may let go of it.
  if (came.length > 0) await swapPiccoLetters(box, letterFor(today, readTaken()));
  return came;
}
