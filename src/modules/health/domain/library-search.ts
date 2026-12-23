// Finding an exercise in the list: by words, equipment and muscles. Pure.
import { normalizeSearch } from '@/utils/search-text';

import {
  catalogExercises,
  type CatalogExercise,
  muscleGroup,
  type MuscleGroup,
  muscleList,
} from '../exercises/catalog';
import { equipments, type Equipment, muscles, type Muscle } from '../exercises/types';

/** What a list needs of an exercise, from the library or the user's own. */
export type ListedExercise = Pick<
  CatalogExercise,
  'id' | 'name' | 'main' | 'helping' | 'weights' | 'level'
> & {
  equipment: Equipment | 'other';
  perSide: boolean;
  timed: boolean;
  /** Whose picture and movement stand for it; null for an own exercise without one. */
  looksLike: string | null;
  own: boolean;
};

type Own = {
  id: string;
  name: string;
  equipment: string;
  weights: number;
  perSide: boolean;
  timed: boolean;
  muscles: readonly string[];
  looksLike: string | null;
  archivedAt: string | null;
};

const isEquipment = (value: string): value is Equipment =>
  (equipments as readonly string[]).includes(value);
const isMuscle = (value: string): value is Muscle => (muscles as readonly string[]).includes(value);

const library: readonly ListedExercise[] = catalogExercises.map((exercise) => ({
  ...exercise,
  perSide: exercise.perSide ?? false,
  timed: exercise.timed ?? false,
  looksLike: exercise.id,
  own: false,
}));

/** The user's own first, then the library. */
export const listExercises = (own: readonly Own[]): ListedExercise[] => [
  ...own
    .filter((exercise) => exercise.archivedAt === null)
    .map((exercise): ListedExercise => ({
      id: exercise.id,
      name: exercise.name,
      equipment: isEquipment(exercise.equipment) ? exercise.equipment : 'other',
      weights: exercise.weights === 2 ? 2 : exercise.weights === 0 ? 0 : 1,
      perSide: exercise.perSide,
      timed: exercise.timed,
      main: exercise.muscles.filter(isMuscle),
      helping: [],
      level: 1,
      looksLike: exercise.looksLike,
      own: true,
    })),
  ...library,
];

export type ExerciseFilter = {
  query: string;
  equipment: ListedExercise['equipment'] | 'own' | null;
  group: MuscleGroup | null;
};

const textOf = (exercise: ListedExercise) =>
  normalizeSearch(
    `${exercise.name} ${exercise.equipment} ${muscleList(exercise.main)} ${exercise.id.replace(/-/g, ' ')}`,
  );

const texts = new WeakMap<ListedExercise, string>();
const searchText = (exercise: ListedExercise): string => {
  const known = texts.get(exercise);
  if (known !== undefined) return known;
  const text = textOf(exercise);
  texts.set(exercise, text);
  return text;
};

/** Every word has to be there; names that start with the query come first. */
export function findExercises(
  list: readonly ListedExercise[],
  { query, equipment, group }: ExerciseFilter,
): ListedExercise[] {
  const needle = normalizeSearch(query);
  const words = needle.split(/\s+/).filter(Boolean);
  const found = list.filter(
    (exercise) =>
      (equipment === null ||
        (equipment === 'own' ? exercise.own : exercise.equipment === equipment)) &&
      (group === null || exercise.main.some((muscle) => muscleGroup(muscle) === group)) &&
      words.every((word) => searchText(exercise).includes(word)),
  );
  if (needle === '') return found;
  const starts = (exercise: ListedExercise) => normalizeSearch(exercise.name).startsWith(needle);
  return [...found].sort((a, b) => Number(starts(b)) - Number(starts(a)));
}
