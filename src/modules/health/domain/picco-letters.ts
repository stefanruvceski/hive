// The letters between Health and the workout app on the Picco: the next workout goes there, what was
// done comes back (ADR 0023). Lines of fields with tabs between; the reader's side, with the whole format,
// is `apps/trening/src/model.rs` in the maintainer's picco-apps. Pure; tested in picco-letters.test.ts.
import { toIsoDate } from './days';
import type { HealthData } from './health-data';
import type { PocketExercise, PocketWorkout } from './pocket-book';
import { onBells } from './session-edit';
import { lastTime, repsAtTop, topKg } from './strength';
import { type DayKind, dayKinds, isStrength, type Session, type SessionExercise } from './types';

const VERSION = '1';
const LONGEST_TEXT = 60;
const MOST_EXERCISES = 30;
const MOST_SETS = 30;
const MOST_KG = 500;
const MOST_REPS = 999;

/** On one line, and no longer than the Picco has room for. */
const clean = (text: string) => text.replace(/\s+/gu, ' ').trim().slice(0, LONGEST_TEXT);
const tenths = (kg: number) => String(Math.round(kg * 10));

function exerciseLines(data: HealthData, date: string, exercise: PocketExercise): string[] {
  const last = lastTime(data.sessions, { id: '', date }, exercise);
  const flags = [
    onBells(exercise) ? 'b' : '',
    exercise.perSide ? 's' : '',
    exercise.timed ? 't' : '',
  ].join('');
  const head = [
    'E',
    exercise.exerciseId ?? '',
    String(exercise.weights),
    flags,
    last ? tenths(topKg(last)) : '0',
    last ? String(repsAtTop(last)) : '0',
    clean(exercise.name),
  ];
  const sets = exercise.sets.map((set) =>
    ['S', tenths(set.kg), String(set.reps), set.warmup ? 'w' : ''].join('\t'),
  );
  return [head.join('\t'), ...sets];
}

/**
 * The next workout for the Picco, and the workouts from it that are in Hive already, so it can let go
 * of them. `minutesAhead` is how far this phone's clock is ahead of UTC.
 */
export function piccoLetter(
  data: HealthData,
  workout: PocketWorkout | null,
  taken: readonly string[],
  minutesAhead: number,
): string {
  const lines = [`${VERSION}\t${minutesAhead}`];
  if (workout) {
    const { date, kind, title, exercises } = workout;
    const bells = data.prefs.bells.map(tenths).join(',');
    const day = date.replaceAll('-', '');
    const rest = String(data.prefs.restSeconds);
    lines.push(['P', `${date} ${kind}`, day, kind, rest, bells, clean(title)].join('\t'));
    for (const exercise of exercises.slice(0, MOST_EXERCISES)) {
      lines.push(...exerciseLines(data, date, exercise));
    }
  }
  lines.push(...taken.map((id) => `T\t${id}`));
  return lines.join('\n');
}

export type PiccoExercise = Omit<SessionExercise, 'id'>;
export type PiccoWorkout = Pick<Session, 'id' | 'date' | 'title' | 'kind'> & {
  startedAt: string;
  finishedAt: string;
  exercises: PiccoExercise[];
};

const wholeNumber = (text: string | undefined, most: number): number | null => {
  const value = text !== undefined && /^\d{1,10}$/u.test(text) ? Number(text) : Number.NaN;
  return value <= most ? value : null;
};

const kindOf = (text: string | undefined): DayKind => {
  const kind = dayKinds.find((known) => known === text);
  return kind && isStrength(kind) ? kind : 'strength-upper';
};

/** When it ended, as it was lived: after midnight it still belongs to the day it began. */
function workoutOf(fields: string[]): PiccoWorkout | null {
  const [, id, , , kind, started, ended, title] = fields;
  const begin = wholeNumber(started, 4_102_444_800);
  const end = wholeNumber(ended, 4_102_444_800);
  if (!id || !/^[a-z0-9]{6,40}$/u.test(id) || !begin || !end || end < begin) return null;
  const from = new Date(begin * 1000);
  return {
    id,
    date: toIsoDate(from),
    title: clean(title ?? '') || 'Strength',
    kind: kindOf(kind),
    startedAt: from.toISOString(),
    finishedAt: new Date(end * 1000).toISOString(),
    exercises: [],
  };
}

function exerciseOf(fields: string[]): PiccoExercise {
  const [, id, weights, flags = '', , , name] = fields;
  return {
    exerciseId: id || null,
    name: clean(name ?? '') || 'Exercise',
    perSide: flags.includes('s'),
    timed: flags.includes('t'),
    weights: wholeNumber(weights, 2) ?? 1,
    done: true,
    toFailure: null,
    sets: [],
  };
}

/** What was done on the Picco; null for what is not such a letter. A broken line is left out. */
export function readPiccoLog(letter: string): PiccoWorkout[] | null {
  const [head = '', ...lines] = letter.split('\n');
  if (head.split('\t')[0] !== VERSION) return null;
  const workouts: PiccoWorkout[] = [];
  let current: PiccoWorkout | null = null;
  for (const line of lines) {
    const fields = line.split('\t');
    if (fields[0] === 'W') {
      current = workoutOf(fields);
      if (current) workouts.push(current);
    } else if (fields[0] === 'E') {
      if (current && current.exercises.length < MOST_EXERCISES) {
        current.exercises.push(exerciseOf(fields));
      }
    } else if (fields[0] === 'S') {
      const sets = current?.exercises.at(-1)?.sets;
      const kg = wholeNumber(fields[1], MOST_KG * 10);
      const reps = wholeNumber(fields[2], MOST_REPS);
      if (!sets || kg === null || !reps || sets.length >= MOST_SETS) continue;
      sets.push({ kg: kg / 10, reps, done: true, warmup: fields[3]?.includes('w') ?? false });
    }
  }
  return workouts
    .map((workout) => ({
      ...workout,
      exercises: workout.exercises.filter((exercise) => exercise.sets.length > 0),
    }))
    .filter((workout) => workout.exercises.length > 0);
}

/** The workout as Health keeps every other. Its id is the Picco's, so it is never there twice. */
export const sessionFromPicco = (workout: PiccoWorkout, newId: () => string): Session => ({
  ...workout,
  id: `picco-${workout.id}`,
  exercises: workout.exercises.map((exercise) => ({ id: newId(), ...exercise })),
  finished: true,
  saunaMinutes: 0,
  note: '',
  watchSyncedAt: null,
  workSeconds: null,
  restSeconds: null,
  rests: null,
});

/** "From your Picco: Legs, 14 sets." */
export function cameText(sessions: readonly Session[]): string {
  const [first, ...others] = sessions;
  if (!first) return '';
  if (others.length > 0) return `From your Picco: ${sessions.length} workouts.`;
  const sets = first.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0);
  return `From your Picco: ${first.title}, ${sets} ${sets === 1 ? 'set' : 'sets'}.`;
}
