import type { Move } from './types';

/** Muscles seen from behind. */
const behind = new Set([
  'glutes',
  'hamstrings',
  'lats',
  'mid_back',
  'traps',
  'rear_delts',
  'lower_back',
  'calves',
  'triceps',
]);

/** From where the main muscles are easiest to see, in degrees around the figure. */
export const bestTurn = (main: readonly string[]) => (behind.has(main[0] ?? '') ? 138 : 32);

/** The moment that says most about a movement: where the muscles work hardest. */
export function bestMoment(move: Move, main: readonly string[]) {
  const hardest = move.keys.reduce((best, key) =>
    (key.effort ?? 0) > (best.effort ?? 0) ? key : best,
  );
  return { time: hardest.t, turn: move.seenFrom ?? bestTurn(main) };
}
