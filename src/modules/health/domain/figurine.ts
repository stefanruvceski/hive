// Which lifts can become a figurine, and what stands on its base. Pure; tested in figurine.test.ts.
import { monthName, monthOf } from './days';
import { type HealthData, isLogged } from './health-data';
import type { ListedExercise } from './library-search';
import { formatShort } from './numbers';
import { doneExercises, workingSets } from './strength';

/** The best set of one exercise, and the day it was done first. */
export type Lift = {
  exerciseId: string;
  name: string;
  /** Whose movement the figure shows. */
  figure: string;
  /** Of one weight; there are two when `weights` is 2. */
  kg: number;
  /** Seconds when `timed`. */
  reps: number;
  timed: boolean;
  weights: number;
  date: string;
};

/** The best of every exercise the figure can show, the heaviest first. */
export function bestLifts(data: HealthData, listed: readonly ListedExercise[]): Lift[] {
  const known = new Map(listed.map((exercise) => [exercise.id, exercise]));
  const best = new Map<string, Lift>();
  // Oldest first, so a set that was only equalled later keeps its day.
  for (const session of data.sessions) {
    if (!isLogged(session)) continue;
    for (const done of doneExercises(session)) {
      const exercise = done.exerciseId === null ? undefined : known.get(done.exerciseId);
      if (!exercise?.looksLike) continue;
      for (const { kg, reps } of workingSets(done)) {
        const before = best.get(exercise.id);
        if (reps <= 0 || (before && !isBetter({ kg, reps }, before))) continue;
        best.set(exercise.id, {
          exerciseId: exercise.id,
          name: exercise.name,
          figure: exercise.looksLike,
          kg,
          reps,
          timed: done.timed,
          weights: done.weights,
          date: session.date,
        });
      }
    }
  }
  return [...best.values()].sort(
    (a, b) => b.kg * Math.max(1, b.weights) - a.kg * Math.max(1, a.weights),
  );
}

type Set = Pick<Lift, 'kg' | 'reps'>;
const isBetter = (a: Set, b: Set) => a.kg > b.kg || (a.kg === b.kg && a.reps > b.reps);

/** "32 kg", "2 × 16 kg", or what was done without a weight: "12 reps", "90 s". */
export function liftText({ kg, reps, timed, weights }: Lift): string {
  if (kg > 0) return `${weights === 2 ? '2 × ' : ''}${formatShort(kg)} kg`;
  return timed ? `${reps} s` : `${reps} reps`;
}

/** What the base says at first: the weight, and the day in a form that is clear everywhere. */
export const baseLines = (lift: Lift): [string, string] => [
  liftText(lift),
  `${Number(lift.date.slice(8))} ${monthName(monthOf(lift.date)).slice(0, 3)} ${lift.date.slice(0, 4)}`,
];

/** Of the file, and so of the model in the slicer: "Goblet squat 32 kg". */
export const figurineName = (lift: Lift): string => `${lift.name} ${liftText(lift)}`;

/** How tall the figure is when it stands, in millimetres. */
export const sizes = [
  { value: '90', label: '9 cm' },
  { value: '120', label: '12 cm' },
  { value: '150', label: '15 cm' },
] as const;
export type Size = (typeof sizes)[number]['value'];
