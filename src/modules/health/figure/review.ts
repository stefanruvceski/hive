// Compares a movement with the limits of a real body. The test runs every exercise through this,
// so a new one cannot bend a joint the wrong way.
import { type LimitedJoint, limits, type Range, shoulderTurnRange } from './limits';
import type { Rig } from './rig';
import type { Move, Tracks } from './types';

export type Problem = {
  joint: string;
  /** Degrees, and how far that is outside the range. */
  value: number;
  over: number;
  /** Seconds into the repetition. */
  time: number;
};

const FRAMES = 40;
/** Tables of healthy joints differ from each other by about this much. */
const TOLERANCE = 5;

function rangeOf(name: string, angles: Record<string, number>): Range | undefined {
  const side = name.slice(-1);
  const joint = name.replace(/[LR]$/, '');
  if (joint === 'shoulderTurn') return shoulderTurnRange(angles[`elevation${side}`] ?? 0);
  return joint in limits ? limits[joint as LimitedJoint] : undefined;
}

/** The worst moment of every joint that leaves its range. */
export function reviewMove(rig: Rig, move: Move, tracks: Tracks): Problem[] {
  const worst = new Map<string, Problem>();
  for (let i = 0; i < FRAMES; i++) {
    const time = (move.duration * i) / FRAMES;
    const { angles } = rig.pose(move, time, tracks);
    for (const [joint, value] of Object.entries(angles)) {
      const range = rangeOf(joint, angles);
      if (!range) continue;
      const over = Math.max(range[0] - value, value - range[1]);
      if (over > TOLERANCE && over > (worst.get(joint)?.over ?? 0)) {
        worst.set(joint, { joint, value: Math.round(value), over: Math.round(over), time });
      }
    }
  }
  return [...worst.values()];
}
