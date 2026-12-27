// New exercises for the strength days: what Claude is asked, and how its answer is read. Pure. The
// answer comes back by paste or from the API; nothing in it is trusted before it is checked here.
import { isObject, objects, text } from '@/utils/json';

import { addDays, mondayOf, weekdayShort } from './days';
import { type HealthData, isLogged, planOfWeek } from './health-data';
import type { ListedExercise } from './library-search';
import { formatShort } from './numbers';
import { startingExercises, strengthRules } from './plan';
import { bellAtMost, lastTime, topKg, workingSets } from './strength';
import { type DayKind, isStrength, type PlannedExercise } from './types';
import { muscleList } from '../exercises/catalog';

export type NewWorkout = { kind: DayKind; exercises: PlannedExercise[] };

/** The strength days of a week, one for each kind, in the order of the week. */
export function strengthDays(data: HealthData, day: string): { kind: DayKind; title: string }[] {
  const days = planOfWeek(data, mondayOf(day)).filter((entry) => isStrength(entry.kind));
  return days.filter(
    (entry, index) => days.findIndex((other) => other.kind === entry.kind) === index,
  );
}

// ---------------------------------------------------------------- the question

export const newWorkoutsInstructions =
  'You are a practical strength coach for an athlete who trains at home, mostly with kettlebells. ' +
  'You change the exercises of the weekly strength workouts. The answer is read by an app, so ' +
  'follow the answer format exactly.';

const HISTORY_DAYS = 56;

/** "swing x5": how often each exercise was done lately, the most repeated first. */
function lately(data: HealthData, today: string): string {
  const since = addDays(today, -HISTORY_DAYS);
  const counts = new Map<string, number>();
  for (const session of data.sessions.filter((entry) => entry.date >= since && isLogged(entry))) {
    for (const { name } of session.exercises) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${name} x${count}`)
    .join(', ');
}

function currentLine(data: HealthData, day: string, exercise: ListedExercise): string {
  const last = lastTime(
    data.sessions,
    { id: '', date: day },
    { exerciseId: exercise.id, name: exercise.name, timed: exercise.timed },
  );
  const sets = last ? workingSets(last) : [];
  if (!last || sets.length === 0) return `${exercise.id} (not done yet)`;
  const kg = topKg(last) > 0 ? ` with ${formatShort(topKg(last))} kg` : '';
  return `${exercise.id} (last time ${sets.map((set) => set.reps).join('/')}${exercise.timed ? ' s' : ''}${kg})`;
}

function libraryLines(library: readonly ListedExercise[]): string[] {
  const groups = new Map<string, string[]>();
  for (const exercise of library) {
    const facts = [
      exercise.id,
      exercise.name,
      muscleList(exercise.main).toLowerCase() || 'muscles unknown',
      `level ${exercise.level}`,
      exercise.weights === 2 && 'two weights',
      exercise.perSide && 'reps for each side',
      exercise.timed && 'in seconds',
    ];
    const line = facts.filter(Boolean).join(' | ');
    const group = exercise.own ? 'my own' : exercise.equipment;
    const lines = groups.get(group);
    if (lines) lines.push(line);
    else groups.set(group, [line]);
  }
  return [...groups].flatMap(([group, lines]) => [`[${group}]`, ...lines]);
}

export type NewWorkoutsQuestion = {
  data: HealthData;
  /** The first day of the new workouts. */
  startsOn: string;
  today: string;
  /** What the user wrote, in any language. */
  wish: string;
  library: readonly ListedExercise[];
};

export function newWorkoutsPrompt(question: NewWorkoutsQuestion): string {
  const { data, startsOn, today, wish, library } = question;
  const byId = new Map(library.map((exercise) => [exercise.id, exercise]));
  const days = strengthDays(data, startsOn);
  const plan = planOfWeek(data, mondayOf(startsOn));
  const history = lately(data, today);
  const example = days.map(({ kind }) => ({
    kind,
    exercises: [{ id: 'exercise-id', sets: 3, reps: 8, kg: 16 }],
  }));
  return [
    'WHAT I WANT',
    wish.trim() || 'I am bored of doing the same exercises. Change most of them.',
    '',
    'MY WEEK (it stays as it is: the same days, the same number of workouts)',
    ...plan.map(
      (day) =>
        `${weekdayShort(day.weekday)}: ${day.title}${isStrength(day.kind) ? ` [${day.kind}]` : ''}${day.sauna ? ', then sauna' : ''}`,
    ),
    data.deloadWeeks.has(mondayOf(startsOn)) &&
      'It is a lighter week: the app takes the weights down by itself.',
    '',
    'WHAT I DO NOW',
    ...days.map(({ kind, title }) => {
      const lines = startingExercises(data, startsOn, kind).flatMap((id) => {
        const exercise = byId.get(id);
        return exercise ? [currentLine(data, startsOn, exercise)] : [];
      });
      return `${kind} (${title}): ${lines.join('; ')}`;
    }),
    history !== '' && `How many times in the last 8 weeks: ${history}.`,
    '',
    'RULES',
    `- Give exactly these workouts, each once: ${days.map((day) => day.kind).join(', ')}.`,
    '- Do what I ask above first. Keep the exercises I like, replace the ones I am tired of.',
    '- 5 to 8 exercises in a workout, the heavy ones with big muscles first, core last.',
    '- strength-legs trains quads, hamstrings, glutes and calves; strength-upper chest and back; strength-shoulders shoulders, arms and core. Leave no big muscle group of the week out.',
    ...strengthRules.map((rule) => `- ${rule}`),
    '- Think of the day before and after: no hard leg work I would feel in the run or the intense swim.',
    '- Unless I ask for something else, keep to the equipment I use now, and add at most two exercises of level 3.',
    `- My kettlebells: ${data.prefs.bells.map(formatShort).join(', ')} kg. "kg" is the weight of one bell; use null when the app should pick it, and for exercises without a weight.`,
    '- "reps" is for each side where the list says so, and seconds where it says "in seconds". Leave warm-up sets out, the app adds them.',
    '- Use only ids from the list below, copied exactly. Never make one up.',
    '',
    'EXERCISES (id | name | main muscles | level)',
    ...libraryLines(library),
    '',
    'ANSWER FORMAT',
    'Answer with one JSON code block and nothing else. "why" is two or three short sentences about what you changed, in the language I wrote in.',
    '```json',
    JSON.stringify({ why: '…', workouts: example }),
    '```',
  ]
    .filter((line) => line !== false)
    .join('\n');
}

/** Everything in one message, for the Claude app instead of the API. */
export const newWorkoutsMessage = (prompt: string): string =>
  `${newWorkoutsInstructions}\n\n${prompt}`;

// ---------------------------------------------------------------- the answer

export type ReadAnswer =
  | {
      ok: true;
      why: string | null;
      workouts: NewWorkout[];
      /** Exercises Claude named that the app does not have. */
      unknown: string[];
      /** Strength days it left out; they stay as they are. */
      untouched: string[];
    }
  | { ok: false; message: string };

const MAX_EXERCISES = 12;
const limits = { sets: [1, 8, 3], reps: [1, 50, 10], seconds: [5, 600, 30] } as const;

/** 8, "8", or the first number of "8-10". */
function numberIn(value: unknown): number | null {
  const found = typeof value === 'string' ? /\d+(?:[.,]\d+)?/.exec(value)?.[0] : value;
  const read = typeof found === 'string' ? Number(found.replace(',', '.')) : found;
  return typeof read === 'number' && Number.isFinite(read) ? read : null;
}

function within(value: unknown, [low, high, usual]: readonly [number, number, number]): number {
  const read = numberIn(value);
  return read === null ? usual : Math.min(high, Math.max(low, Math.round(read)));
}

/** The JSON of an answer, also with words around it or quotes a chat made curly. */
function jsonIn(answer: string): unknown {
  const from = answer.indexOf('{');
  const to = answer.lastIndexOf('}');
  if (from < 0 || to < from) return null;
  const found = answer.slice(from, to + 1).replace(/\u00a0/g, ' ');
  const tidy = found.replace(/[“”„]/g, '"').replace(/,\s*([}\]])/g, '$1');
  for (const candidate of [found, tidy]) {
    try {
      return JSON.parse(candidate) as unknown;
    } catch {
      // The next one, or no answer at all.
    }
  }
  return null;
}

const plain = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

function kgFor(value: unknown, exercise: ListedExercise, bells: readonly number[]): number | null {
  const kg = numberIn(value);
  if (kg === null || kg <= 0 || kg > 300 || exercise.weights === 0) return null;
  // Only a bell the user has; a dumbbell or a barbell can be any weight.
  return exercise.equipment === 'kettlebell' ? bellAtMost(kg, bells) : kg;
}

export function readNewWorkouts(
  answer: string,
  days: readonly { kind: DayKind; title: string }[],
  library: readonly ListedExercise[],
  bells: readonly number[],
): ReadAnswer {
  const json = jsonIn(answer);
  if (!isObject(json)) {
    return {
      ok: false,
      message: answer.includes('{')
        ? 'The answer is not whole. Copy all of it from Claude, to the last line.'
        : 'There are no workouts in this answer. Copy Claude’s whole answer and paste it here.',
    };
  }
  const byId = new Map(library.map((exercise) => [exercise.id, exercise]));
  const byName = new Map(library.map((exercise) => [plain(exercise.name), exercise]));
  const unknown: string[] = [];
  const given = objects(json['workouts']);
  const workouts = days.flatMap(({ kind }): NewWorkout[] => {
    const workout = given.find((entry) => text(entry['kind'])?.trim().toLowerCase() === kind);
    const exercises: PlannedExercise[] = [];
    for (const entry of objects(workout?.['exercises'])) {
      const id = (text(entry['id']) ?? text(entry['name']) ?? '').trim();
      const exercise = byId.get(id.toLowerCase()) ?? byId.get(id) ?? byName.get(plain(id));
      if (!exercise) {
        if (id && !unknown.includes(id)) unknown.push(id);
        continue;
      }
      if (exercises.some((other) => other.exerciseId === exercise.id)) continue;
      exercises.push({
        exerciseId: exercise.id,
        sets: within(entry['sets'], limits.sets),
        reps: within(entry['reps'], exercise.timed ? limits.seconds : limits.reps),
        kg: kgFor(entry['kg'], exercise, bells),
      });
    }
    return exercises.length > 0 ? [{ kind, exercises: exercises.slice(0, MAX_EXERCISES) }] : [];
  });
  if (workouts.length === 0) {
    return {
      ok: false,
      message:
        'None of the exercises in this answer are in Hive. Ask Claude to use only ids from the list.',
    };
  }
  return {
    ok: true,
    why: text(json['why']),
    workouts,
    unknown,
    untouched: days
      .filter(({ kind }) => !workouts.some((workout) => workout.kind === kind))
      .map(({ title }) => title),
  };
}

// ---------------------------------------------------------------- the change

export type WorkoutChange = {
  title: string;
  kind: DayKind;
  exercises: { id: string; name: string; amount: string; isNew: boolean }[];
  /** Names of what is no longer in it. */
  out: string[];
};

/** "3 × 10, 16 kg" */
function amountOf(planned: PlannedExercise, exercise: ListedExercise): string {
  const kg = planned.kg === null ? '' : `, ${formatShort(planned.kg)} kg`;
  return `${planned.sets} × ${planned.reps}${exercise.timed ? ' s' : ''}${kg}`;
}

/** What each workout becomes, next to what it is now. */
export function workoutChanges(
  question: Pick<NewWorkoutsQuestion, 'data' | 'startsOn' | 'library'>,
  workouts: readonly NewWorkout[],
): WorkoutChange[] {
  const { data, startsOn, library } = question;
  const byId = new Map(library.map((exercise) => [exercise.id, exercise]));
  const titles = new Map(strengthDays(data, startsOn).map((day) => [day.kind, day.title]));
  return workouts.map(({ kind, exercises }) => {
    const now = startingExercises(data, startsOn, kind);
    const next = new Set(exercises.map((exercise) => exercise.exerciseId));
    return {
      kind,
      title: titles.get(kind) ?? '',
      exercises: exercises.flatMap((planned) => {
        const exercise = byId.get(planned.exerciseId);
        if (!exercise) return [];
        return [
          {
            id: exercise.id,
            name: exercise.name,
            amount: amountOf(planned, exercise),
            isNew: !now.includes(exercise.id),
          },
        ];
      }),
      out: now.flatMap((id) => (next.has(id) ? [] : (byId.get(id)?.name ?? []))),
    };
  });
}
