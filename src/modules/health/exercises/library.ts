import { bodyweight } from './bodyweight';
import { lookAhead } from './gaze';
import { gym } from './gym';
import { kettlebellCore } from './kettlebell-core';
import { kettlebellLower } from './kettlebell-lower';
import { kettlebellUpper } from './kettlebell-upper';
import type { Exercise } from './types';

/** The eyes follow the bell between the legs. */
const looksDown = new Set(['kb-figure-eight', 'kb-lunge-pass-through']);

const all: readonly Exercise[] = [
  ...kettlebellLower,
  ...kettlebellUpper,
  ...kettlebellCore,
  ...bodyweight,
  ...gym,
];

/** Every exercise with a 3D movement, kettlebells first. */
export const exercises: readonly Exercise[] = all.map((exercise) =>
  looksDown.has(exercise.id) ? exercise : { ...exercise, move: lookAhead(exercise.move) },
);

const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));

export const findExercise = (id: string): Exercise | undefined => byId.get(id);
