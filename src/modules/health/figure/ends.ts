// The two moments that say what an exercise is: where a repetition starts and where it ends. Pure; tested
// in ink.test.ts.
import type { Reel } from './reel';
import type { Move } from './types';

/** A joint that moves less (metres) only breathes: 1.5 cm in a hold, 4.5 cm in the smallest exercise. */
const BREATH = 0.03;

/**
 * The moments to draw: where a repetition starts, and the pose farthest from there. Only the first when the
 * figure just breathes.
 */
export function endsOf(reel: Reel, move: Move): readonly number[] {
  if (move.ends) return move.ends;
  const start = new Map([...reel.at(0).bones].map(([name, { at }]) => [name, at.clone()]));
  let end: number | null = null;
  let farthest = 0;
  for (const { t } of move.keys) {
    let way = 0;
    let most = 0;
    for (const [name, { at }] of reel.at(t).bones) {
      const moved = start.get(name)?.distanceTo(at) ?? 0;
      way += moved;
      most = Math.max(most, moved);
    }
    if (most > BREATH && way > farthest) {
      farthest = way;
      end = t;
    }
  }
  return end === null ? [0] : [0, end];
}
