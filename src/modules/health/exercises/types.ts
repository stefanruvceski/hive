import type { Move } from '../figure/types';

/** Names used by the 3D body; stored in the library only, never in the database. */
export const muscles = [
  'chest',
  'abs',
  'serratus',
  'obliques',
  'lats',
  'traps',
  'mid_back',
  'lower_back',
  'glutes',
  'abductors',
  'front_delts',
  'side_delts',
  'rear_delts',
  'biceps',
  'triceps',
  'forearms',
  'quads',
  'adductors',
  'hamstrings',
  'calves',
  'shins',
  'neck',
] as const;

export type Muscle = (typeof muscles)[number];

export const equipments = [
  'kettlebell',
  'bodyweight',
  'dumbbell',
  'barbell',
  'pull-up bar',
  'mobility',
] as const;

export type Equipment = (typeof equipments)[number];

export type Exercise = {
  /** Stored with every logged set — never rename. */
  id: string;
  name: string;
  equipment: Equipment;
  /** How many weights: 2 = one in each hand. */
  weights: 0 | 1 | 2;
  main: readonly Muscle[];
  helping: readonly Muscle[];
  /** Reps are counted for each side. */
  perSide?: boolean;
  /** Counted in seconds: holds and carries. */
  timed?: boolean;
  /** 1 = start here, 3 = learn the parts first. */
  level: 1 | 2 | 3;
  steps: readonly string[];
  move: Move;
};
