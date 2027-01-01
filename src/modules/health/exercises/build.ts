// Turns positions into repetitions.
import {
  at,
  dip,
  feet,
  freeLeft,
  halfHinge,
  hinge,
  type Pose,
  rackR,
  racks,
  stand,
  straightLegs,
  topR,
  tops,
} from './poses';
import type { Key, Move } from '../figure/types';

type Pace = { down?: number; hold?: number; up?: number; rest?: number };

const round = (value: number) => Math.round(value * 1000) / 1000;

/** The part before (`from`) and the other end (`to`) of a controlled repetition. */
export function reps(
  from: Pose,
  to: Pose,
  { down = 1.4, hold = 0.25, up = 1.05, rest = 0.5 }: Pace = {},
  rest_: Omit<Move, 'keys' | 'duration'> = {},
): Move {
  return {
    ...rest_,
    duration: round(down + hold + up + rest),
    keys: [
      { t: 0, ...from, effort: 0.4 },
      { t: down, ...to, effort: 0.85 },
      { t: round(down + hold), ...to, effort: 1 },
      { t: round(down + hold + up), ...from, effort: 0.55 },
    ],
  };
}

/** The same, for work that starts at the bottom: presses, curls, rows, raises. */
export const lifts = (
  from: Pose,
  to: Pose,
  pace: Pace = {},
  rest: Omit<Move, 'keys' | 'duration'> = {},
): Move => reps(from, to, { down: 1.05, hold: 0.35, up: 1.35, rest: 0.35, ...pace }, rest);

/** How far a hand is after a quarter, half and three quarters of the way, starting and ending at rest. */
const EASED = [0.156, 0.5, 0.844] as const;

/**
 * `lifts` for a hand that goes around a joint: between two keys it would cut the corner, and the elbow
 * would bend and stretch again on the way. `path` gives the pose for a share of the way, 0 to 1.
 */
export const arcs = (
  path: (share: number) => Pose,
  { down = 1.05, hold = 0.35, up = 1.35, rest = 0.35 }: Pace = {},
  rest_: Omit<Move, 'keys' | 'duration'> = {},
): Move =>
  sequence(
    [
      [0, path(0), 0.4],
      ...EASED.map((share) => [down / 4, path(share), 0.4 + 0.45 * share] as const),
      [down / 4, path(1), 0.85],
      [hold, path(1), 1],
      ...EASED.map((share) => [up / 4, path(1 - share), 1 - 0.45 * share] as const),
    ],
    up / 4 + rest,
    rest_,
  );

/** Any number of positions, each reached `after` seconds from the one before; it ends as it began. */
export function sequence(
  steps: readonly (readonly [after: number, pose: Pose, effort?: number])[],
  back: number,
  rest: Omit<Move, 'keys' | 'duration'> = {},
): Move {
  let t = 0;
  const keys: Key[] = steps.map(([after, pose, effort = 0.7]) => {
    t = round(t + after);
    return { t, ...pose, effort };
  });
  return { ...rest, duration: round(t + back), keys };
}

/** One leg or arm, then the other. */
export const bothSides = (
  middle: Pose,
  left: Pose,
  right: Pose,
  pace = 1,
  rest: Omit<Move, 'keys' | 'duration'> = {},
): Move =>
  sequence(
    [
      [0, middle, 0.5],
      [0.7 * pace, left, 1],
      [0.2 * pace, left, 1],
      [0.7 * pace, middle, 0.5],
      [0.15 * pace, middle, 0.5],
      [0.7 * pace, right, 1],
      [0.2 * pace, right, 1],
    ],
    0.85 * pace,
    rest,
  );

/** Lying on the back: straight legs from the floor to upright and down again. */
export const legLift = (lying: Pose, rest: Omit<Move, 'keys' | 'duration'>): Move => {
  const legs = (up: number): Pose => ({
    ...lying,
    foot: straightLegs(lying.hip ?? [0, 0.115, 0], up),
    weight: 0,
  });
  return sequence(
    [
      [0, legs(91), 0.5],
      [0.5, legs(122), 0.8],
      [0.45, legs(152), 0.8],
      [0.5, legs(174), 0.6],
      [0.3, legs(174), 0.6],
      [0.6, legs(152), 0.8],
      [0.55, legs(122), 1],
      [0.6, legs(91), 0.6],
    ],
    0.25,
    rest,
  );
};

/** A held position, breathing. */
export const holds = (pose: Pose, rest: Omit<Move, 'keys' | 'duration'> = {}): Move => {
  const y = pose.hip?.[1] ?? 0.935;
  const breath: Pose = { ...pose, hip: [pose.hip?.[0] ?? 0, y - 0.006, pose.hip?.[2] ?? 0] };
  return {
    ...rest,
    duration: 3.6,
    keys: [
      { t: 0, ...pose, effort: 0.7 },
      { t: 1.8, ...breath, effort: 1 },
    ],
  };
};

// ---- ballistics: the hips throw the bell, the arm only guides it

type SwingHands = { back: Pose; low: Pose; mid: Pose; top: Pose };

/** Hike, drive, float, fall. */
export function swingWith(
  { back, low, mid, top }: SwingHands,
  rest: Omit<Move, 'keys' | 'duration'>,
  footing: Pose = feet(0.25, 22),
): Move {
  return {
    balance: 0.5,
    ...rest,
    duration: 1.9,
    ends: [0.88, 0],
    keys: [
      { t: 0, ...stand, pelvis: [-2, 0, 0], ...top, ...footing, effort: 0.55 },
      { t: 0.42, hip: [0, 0.905, -0.07], pelvis: [14, 0, 0], ...mid, effort: 0.25 },
      {
        t: 0.64,
        hip: [0, 0.845, -0.2],
        pelvis: [42, 0, 0],
        head: [-8, 0, 0],
        ...low,
        effort: 0.45,
      },
      { t: 0.88, ...hinge, ...back, effort: 0.85 },
      { t: 1.1, hip: [0, 0.845, -0.18], pelvis: [42, 0, 0], head: [-8, 0, 0], ...low, effort: 1 },
      {
        t: 1.32,
        hip: [0, 0.935, -0.01],
        pelvis: [-3, 0, 0],
        spine: [-2, 0, 0],
        head: [2, 0, 0],
        ...mid,
        effort: 1,
      },
    ],
  };
}

const hikeR: Pose = { handR: at.reach(-25, 34, 1), palmR: -75, swingR: 14 };
const passR: Pose = { handR: at.reach(2, -60, 1), palmR: -65, swingR: 0 };
const hikes: Pose = { hand: at.reach(-26, 14, 1), palm: -70, swing: 14 };
const passes: Pose = { hand: at.reach(4, -30, 1), palm: -60, swing: 0 };
const lowBack: Pose = {
  hip: [0, 0.82, -0.25],
  pelvis: [54, 0, 0],
  spine: [3, 0, -8],
  head: [-12, 0, 0],
};

type Ballistic = { double?: boolean };

/** From between the legs to the rack. Ends standing in the rack at 0.8 s. */
export const cleanKeys = ({ double }: Ballistic = {}): Key[] => [
  {
    t: 0,
    ...lowBack,
    ...(double ? { spine: [3, 0, 0] as const } : { ...freeLeft }),
    ...(double ? hikes : hikeR),
    ...feet(double ? 0.32 : 0.25, double ? 22 : 18),
    effort: 0.6,
  },
  { t: 0.26, ...halfHinge, ...(double ? passes : passR), effort: 1 },
  {
    t: 0.5,
    ...stand,
    ...(double
      ? { hand: at.chest(0.16, -0.36, 0.18), palm: -35, swing: 14 }
      : { handR: at.chest(0.13, -0.36, 0.17), palmR: -35, swingR: 14 }),
    effort: 1,
  },
  { t: 0.78, ...stand, ...(double ? racks : rackR), effort: 0.5 },
];

/** From the rack back down between the legs, starting at `t`; the repetition ends 1 s later. */
export const dropKeys = (t: number, { double }: Ballistic = {}): Key[] => [
  { t: round(t), ...stand, ...(double ? racks : rackR), effort: 0.4 },
  {
    t: round(t + 0.45),
    hip: [0, 0.915, -0.07],
    pelvis: [10, 0, 0],
    head: [-4, 0, 0],
    ...(double
      ? { hand: at.chest(0.15, -0.4, 0.19), palm: -40, swing: 10 }
      : { handR: at.chest(0.12, -0.4, 0.18), palmR: -40, swingR: 10 }),
    effort: 0.4,
  },
  {
    t: round(t + 0.75),
    ...halfHinge,
    ...(double ? passes : { ...passR, handR: at.reach(6, -40, 1) }),
    effort: 0.4,
  },
];

export const timed = (
  keys: readonly Key[],
  duration: number,
  rest: Omit<Move, 'keys' | 'duration'> = {},
): Move => ({
  ...rest,
  duration: round(duration),
  keys,
});

/** Moves keys later. */
export const later = (keys: readonly Key[], by: number): Key[] =>
  keys.map((key) => ({ ...key, t: round(key.t + by) }));

/** From between the legs straight to lockout. */
export function snatch({ double }: Ballistic = {}): Move {
  const start = cleanKeys({ double }).slice(0, 2);
  const hand = (place: Pose['hand'], palm: number, swing: number): Pose =>
    double ? { hand: place, palm, swing } : { handR: place, palmR: palm, swingR: swing };
  return timed(
    [
      ...start,
      { t: 0.46, ...stand, ...hand(at.chest(0.17, -0.18, 0.25), -55, 0), effort: 1 },
      { t: 0.68, ...stand, ...hand(at.chest(0.2, 0.26, 0.22), -35, 45), effort: 0.8 },
      { t: 0.98, ...stand, ...(double ? tops : topR), effort: 0.8 },
      { t: 1.7, ...stand, ...(double ? tops : topR), effort: 0.4 },
      { t: 2.1, ...stand, ...hand(at.chest(0.2, 0.26, 0.24), -30, 60), effort: 0.3 },
      {
        t: 2.4,
        hip: [0, 0.92, -0.06],
        pelvis: [8, 0, 0],
        ...hand(at.chest(0.17, -0.18, 0.28), -60, 4),
        effort: 0.4,
      },
      { t: 2.8, ...halfHinge, ...hand(at.reach(8, -30, 1), -70, 0), effort: 0.5 },
    ],
    3.2,
    { balance: 0.7, hands: double ? 'LR' : 'R' },
  );
}

/** Knees bend, then the legs send the bell up. */
export const drive = (
  from: Pose,
  middle: Pose,
  to: Pose,
  rest: Omit<Move, 'keys' | 'duration'> = {},
): Move =>
  sequence(
    [
      [0, { ...stand, ...from }, 0.4],
      [0.32, { ...dip, ...from }, 0.8],
      [0.22, { ...stand, ...from }, 1],
      [0.22, { ...stand, ...middle }, 1],
      [0.28, { ...stand, ...to }, 1],
      [0.5, { ...stand, ...to }, 0.5],
      [0.45, { ...stand, ...middle }, 0.4],
      [0.45, { ...stand, ...from }, 0.4],
    ],
    0.5,
    rest,
  );
