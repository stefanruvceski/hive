// Compares a movement with the limits of a real body. The test runs every exercise through this,
// so a new one cannot bend a joint the wrong way.
import { fromRod, type Rod } from './arm';
import { armBehindRange, type LimitedJoint, limits, type Range, shoulderTurnRange } from './limits';
import { type BodyPose, bellRadius, type Rig } from './rig';
import { type Side, sides } from './skeleton';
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
  if (joint === 'armBehind') return armBehindRange(angles[`elevation${side}`] ?? 0);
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

export type Overlap = {
  what: string;
  /** How deep, in centimetres. */
  deep: number;
  time: number;
};

/** Limbs as rods with round ends, a little thinner than the skin: skin gives way, bones do not. */
const rods = {
  thigh: { from: 'thigh', to: 'shin', start: 0.2, end: 0.6, thick: 0.066 },
  knee: { from: 'thigh', to: 'shin', start: 0.6, end: 1, thick: 0.053 },
  shin: { from: 'shin', to: 'foot', start: 0, end: 1, thick: 0.046 },
  forearm: { from: 'fore', to: 'hand', start: 0, end: 1, thick: 0.031 },
} as const;
const HEAD_THICK = 0.075;

function rodOf(pose: BodyPose, name: keyof typeof rods, side: Side): Rod | null {
  const { from, to, start, end, thick } = rods[name];
  const [a, b] = [pose.bones.get(from + side)?.at, pose.bones.get(to + side)?.at];
  if (!a || !b) return null;
  return { from: a.clone().lerp(b, start), to: a.clone().lerp(b, end), thick };
}

/** Skin that is pressed in, and rods that are not quite the body: this deep is touching, in cm. */
export const TOUCHING = 2.2;

/**
 * Where a bell or a forearm goes into the body, or a bell into the other bell, by more than the
 * tolerance (centimetres). Rods and balls instead of the skin: rough, but quick enough to look at
 * every exercise in a test.
 */
export function reviewOverlaps(
  rig: Rig,
  move: Move,
  tracks: Tracks,
  tolerance = TOUCHING,
): Overlap[] {
  const worst = new Map<string, Overlap>();
  const note = (what: string, deep: number, time: number) => {
    if (deep * 100 > Math.max(tolerance, worst.get(what)?.deep ?? 0)) {
      worst.set(what, { what, deep: Math.round(deep * 1000) / 10, time });
    }
  };
  for (let i = 0; i < FRAMES; i++) {
    const time = (move.duration * i) / FRAMES;
    const pose = rig.pose(move, time, tracks);
    const [head, top] = [pose.bones.get('head')?.at, pose.bones.get('headTop')?.at];
    const solid: [name: string, rod: Rod][] = [];
    for (const side of sides) {
      for (const name of ['thigh', 'knee', 'shin'] as const) {
        const rod = rodOf(pose, name, side);
        if (rod) solid.push([name + side, rod]);
      }
    }
    if (head && top) {
      const to = head.clone().lerp(top, 0.65);
      solid.push(['head', { from: head.clone().lerp(top, 0.35), to, thick: HEAD_THICK }]);
    }
    const arms = sides.flatMap((side) => {
      const rod = rodOf(pose, 'forearm', side);
      return rod ? [[`forearm${side}`, rod] as const] : [];
    });
    const balls = pose.gear
      .filter(({ kind }) => kind === 'kettlebell')
      .map(({ at, down, kg }) => {
        const radius = bellRadius(kg);
        return { at: at.clone().addScaledVector(down, radius + 0.062), radius };
      });
    for (const { at, radius } of balls) {
      for (const [name, { from, to, thick }] of [...solid, ...arms]) {
        note(`bell in ${name}`, radius + thick - fromRod(at, from, to), time);
      }
    }
    const [one, two] = balls;
    if (one && two) note('bell in bell', one.radius + two.radius - one.at.distanceTo(two.at), time);
    for (const [arm, forearm] of arms) {
      for (const [name, { from, to, thick }] of solid) {
        for (const share of [0.15, 0.4, 0.65, 0.9]) {
          const point = forearm.from.clone().lerp(forearm.to, share);
          note(`${arm} in ${name}`, forearm.thick + thick - fromRod(point, from, to), time);
        }
      }
    }
  }
  return [...worst.values()];
}
