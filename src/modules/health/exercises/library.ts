import { bodyweight } from './bodyweight';
import { gym } from './gym';
import { kettlebellCore } from './kettlebell-core';
import { kettlebellLower } from './kettlebell-lower';
import { kettlebellUpper } from './kettlebell-upper';
import type { Exercise } from './types';

/** Every exercise with a 3D movement, kettlebells first. */
export const exercises: readonly Exercise[] = [
  ...kettlebellLower,
  ...kettlebellUpper,
  ...kettlebellCore,
  ...bodyweight,
  ...gym,
];

const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));

export const findExercise = (id: string): Exercise | undefined => byId.get(id);
