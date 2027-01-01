// The day's workout as a little book for an e-reader: what is in it, and the words on its pages. The
// drawings come from figure/ink.ts. Pure; tested in pocket-book.test.ts.
import { escapeXml } from '@/utils/escape-xml';

import { analyzeDay } from './analysis';
import { addDays, dateShort, dayLong } from './days';
import { type HealthData, planFor } from './health-data';
import type { ListedExercise } from './library-search';
import { formatDuration, formatKg } from './numbers';
import { plannedWorkout, startingExercise, startingExercises } from './plan';
import { setLines, topKg, workingSets } from './strength';
import { type DayKind, isStrength, type SessionExercise, type SetEntry } from './types';

export type PocketExercise = Omit<SessionExercise, 'id'> & {
  /** Whose movement the figure shows; null for an own exercise without one. */
  figure: string | null;
};

export type PocketWorkout = {
  date: string;
  kind: DayKind;
  title: string;
  exercises: PocketExercise[];
};

/** Nothing is in the hand: the figure still needs some weight to know how large a bell would be. */
const NO_WEIGHT = 16;
export const figureKg = (exercise: PocketExercise): number =>
  topKg({ ...exercise, id: '' }) || NO_WEIGHT;

/** The strength workout of a day: what is left of the one going on, or what the plan starts with. */
export function pocketWorkout(
  data: HealthData,
  date: string,
  listed: readonly ListedExercise[],
): PocketWorkout | null {
  const find = (id: string | null) => listed.find((exercise) => exercise.id === id);
  const sessions = data.sessionsOn.get(date) ?? [];
  const open = sessions.find((session) => !session.finished);
  if (open) {
    const exercises = open.exercises.flatMap(({ id: _id, ...exercise }): PocketExercise[] => {
      const sets = exercise.sets.filter((set) => !set.done);
      if (exercise.done || sets.every((set) => set.warmup)) return [];
      return [{ ...exercise, sets, figure: find(exercise.exerciseId)?.looksLike ?? null }];
    });
    return exercises.length > 0 ? { date, kind: open.kind, title: open.title, exercises } : null;
  }
  const plan = planFor(data, date);
  if (!plan || !isStrength(plan.kind) || sessions.length > 0) return null;
  const given = plannedWorkout(data, date, plan.kind)?.exercises ?? [];
  const exercises = startingExercises(data, date, plan.kind).flatMap((id): PocketExercise[] => {
    const exercise = find(id);
    if (!exercise) return [];
    const { name, perSide, timed, weights, looksLike } = exercise;
    const info = { exerciseId: id, name, perSide, timed, weights };
    const planned = given.find(({ exerciseId }) => exerciseId === id);
    return [{ ...startingExercise(data, { id: '', date }, info, planned), figure: looksLike }];
  });
  return exercises.length > 0 ? { date, kind: plan.kind, title: plan.title, exercises } : null;
}

/** The first workout from `from` on that is still to be done, at most a week ahead. */
export function nextPocketWorkout(
  data: HealthData,
  from: string,
  listed: readonly ListedExercise[],
  today: string,
): PocketWorkout | null {
  for (let days = 0; days < 7; days += 1) {
    const date = addDays(from, days);
    // Done by the watch or checked off by hand; a workout that is going on is not done yet.
    const isGoing = data.sessionsOn.get(date)?.some((session) => !session.finished);
    if (!isGoing && analyzeDay(data, date, today).status === 'done') continue;
    const workout = pocketWorkout(data, date, listed);
    if (workout) return workout;
  }
  return null;
}

export const pocketTitle = ({ title, date }: Pick<PocketWorkout, 'title' | 'date'>): string =>
  `${title}, ${dateShort(date)}`;

/** "16 kg × 8", or "30 s" for a timed one. */
function setText({ kg, reps }: SetEntry, { timed, weights }: PocketExercise): string {
  const amount = timed ? formatDuration(reps) : String(reps);
  if (kg <= 0) return timed ? amount : `${amount} reps`;
  return `${weights === 2 ? '2 × ' : ''}${formatKg(kg)} × ${amount}`;
}

/** "24 kg × 10, 10, each side". */
export const workText = (exercise: PocketExercise): string =>
  `${setLines({ ...exercise, id: '' }).join('; ')}${exercise.perSide ? ', each side' : ''}`;

const tag = (name: string, text: string) => `<${name}>${escapeXml(text)}</${name}>`;

/** The first page: the day and everything that is coming. */
export const titlePage = ({ title, date, exercises }: Omit<PocketWorkout, 'kind'>): string =>
  [
    tag('h1', title),
    tag('p', `${dayLong(date)} ${dateShort(date)}`),
    `<ol>${exercises
      .map(
        (exercise) =>
          `<li><b>${escapeXml(exercise.name)}</b><br/>${escapeXml(workText(exercise))}</li>`,
      )
      .join('')}</ol>`,
  ].join('');

/** Before the drawing: what to do, and how. */
export function exercisePage(exercise: PocketExercise, steps: readonly string[]): string {
  const warmups = exercise.sets.filter((set) => set.warmup);
  return [
    tag('h1', exercise.name),
    `<p><b>${escapeXml(workText(exercise))}</b></p>`,
    warmups.length > 0
      ? tag('p', `Warm up: ${warmups.map((set) => setText(set, exercise)).join(', ')}`)
      : '',
    steps.length > 0 ? `<ol>${steps.map((step) => tag('li', step)).join('')}</ol>` : '',
  ].join('');
}

/** After it: the sets to count off, and what comes next. */
export const turnPage = (exercise: PocketExercise, next: PocketExercise | undefined): string =>
  [
    tag('h2', 'Your turn'),
    ...workingSets({ ...exercise, id: '' }).map((set, index) =>
      tag('p', `${index + 1}.  ${setText(set, exercise)}`),
    ),
    tag('p', next ? `Next: ${next.name}` : 'That was all of it. Tick it off in Hive.'),
  ].join('');
