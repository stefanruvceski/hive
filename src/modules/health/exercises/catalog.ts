import catalog from './catalog.json';
import type { Exercise, Muscle } from './types';

/** An exercise without its steps and movement: cheap to load, enough for lists and logs. */
export type CatalogExercise = Omit<Exercise, 'steps' | 'move'>;

export const catalogExercises = catalog as readonly CatalogExercise[];

const byId = new Map(catalogExercises.map((exercise) => [exercise.id, exercise]));

export const inCatalog = (id: string): CatalogExercise | undefined => byId.get(id);

export const muscleGroups = ['Legs', 'Back', 'Chest', 'Shoulders', 'Arms', 'Core'] as const;

export type MuscleGroup = (typeof muscleGroups)[number];

const groupOf: Record<Muscle, MuscleGroup> = {
  quads: 'Legs',
  hamstrings: 'Legs',
  glutes: 'Legs',
  adductors: 'Legs',
  abductors: 'Legs',
  calves: 'Legs',
  shins: 'Legs',
  lats: 'Back',
  mid_back: 'Back',
  lower_back: 'Back',
  traps: 'Back',
  neck: 'Back',
  chest: 'Chest',
  serratus: 'Chest',
  front_delts: 'Shoulders',
  side_delts: 'Shoulders',
  rear_delts: 'Shoulders',
  biceps: 'Arms',
  triceps: 'Arms',
  forearms: 'Arms',
  abs: 'Core',
  obliques: 'Core',
};

export const muscleGroup = (muscle: Muscle): MuscleGroup => groupOf[muscle];

const muscleNames: Partial<Record<Muscle, string>> = {
  mid_back: 'mid back',
  lower_back: 'lower back',
  front_delts: 'front shoulders',
  side_delts: 'side shoulders',
  rear_delts: 'rear shoulders',
  abductors: 'outer hips',
  adductors: 'inner thighs',
};

export const muscleName = (muscle: Muscle): string => muscleNames[muscle] ?? muscle;

/** "Glutes, hamstrings" */
export function muscleList(list: readonly Muscle[]): string {
  const text = list.map(muscleName).join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
