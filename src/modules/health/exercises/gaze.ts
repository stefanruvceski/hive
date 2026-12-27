// Where people look while they lift, measured on photographs of real people (scripts/figure/README.md).
import type { Key, Move, Point } from '../figure/types';

/** Leaning less than this the head just stays on the trunk; from the other on it is a plank or a fold. */
const LEANS = { from: 8, to: 74 };
/** A trunk bent to the side has a gaze of its own: up to the bell, or along with the bend. */
const STRAIGHT = 15;

/**
 * How far the neck bends back for a trunk that leans `lean` degrees forward. Nobody stares at their
 * feet: in a squat the eyes stay on the horizon, in a hinge they rest on the floor a few steps ahead.
 */
export const neckFor = (lean: number): number => -Math.round(lean - lean ** 2 / 150);

/** Fills every key in, so that a changed one never changes the ones after it. */
export function lookAhead(move: Move): Move {
  if (move.planted) return move;
  let pelvis: Point = [0, 0, 0];
  let spine: Point = [0, 0, 0];
  let head: Point = [0, 0, 0];
  const keys = move.keys.map((key): Key => {
    pelvis = key.pelvis ?? pelvis;
    spine = key.spine ?? spine;
    head = key.head ?? head;
    const lean = pelvis[0] + spine[0];
    const straight = Math.abs(pelvis[1] + spine[1]) < STRAIGHT;
    // A chin on the chest (a fold) is meant.
    const free = head[0] <= 0 && straight && lean >= LEANS.from && lean <= LEANS.to;
    return { ...key, head: free ? [neckFor(lean), head[1], head[2]] : head };
  });
  return { ...move, keys };
}
