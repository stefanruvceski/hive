// Whole-body positions and hand places that many exercises share. Metres and degrees.
import type { Foot, Key, Place, Point } from '../figure/types';

type Pose = Omit<Key, 't'>;

const body = (hip: Point, pelvis: Point, spine: Point = [0, 0, 0], head: Point = [0, 0, 0]) => ({
  hip,
  pelvis,
  spine,
  head,
});

export const feet = (width = 0.17, turn = 14, z = -0.03): Pose => ({ foot: [width, z, turn] });

export const stand: Pose = body([0, 0.95, -0.03], [0, 0, 0]);
/** Knees soft, about to jump or drive. */
export const dip: Pose = body([0, 0.84, -0.06], [4, 0, 0]);
export const squat: Pose = body([0, 0.455, -0.195], [24, 0, 0], [4, 0, 0], [-7, 0, 0]);
export const halfSquat: Pose = body([0, 0.62, -0.17], [22, 0, 0], [3, 0, 0], [-6, 0, 0]);
/** Hips far back, shins upright, back flat. */
export const hinge: Pose = body([0, 0.8, -0.27], [60, 0, 0], [3, 0, 0], [-13, 0, 0]);
export const halfHinge: Pose = body([0, 0.88, -0.14], [30, 0, 0], [2, 0, 0], [-6, 0, 0]);
/** Low enough to pick something up from the floor. */
export const pickUp: Pose = body([0, 0.6, -0.27], [50, 0, 0], [4, 0, 0], [-12, 0, 0]);

/** One knee just off the floor; `front` leg forward. */
export const splitDown: Pose = {
  ...body([0, 0.53, -0.26], [10, 0, 0], [0, 0, 0], [-4, 0, 0]),
};
export const splitFeet = (front: 'L' | 'R' = 'L', back = -0.76, heel = 62): Pose => {
  const ahead: Foot = [front === 'L' ? 0.11 : -0.11, -0.03, front === 'L' ? 6 : -6];
  const behind: Foot = [front === 'L' ? -0.11 : 0.11, back, 0, 0, heel];
  return front === 'L' ? { footL: ahead, footR: behind } : { footR: ahead, footL: behind };
};
export const splitUp: Pose = body([0, 0.87, -0.24], [4, 0, 0]);

/** Kneeling on both knees, toes tucked. */
export const kneel: Pose = {
  ...body([0, 0.52, -0.05], [0, 0, 0]),
  foot: [0.12, -0.52, 0, 0, 62],
};

/** On the back, knees bent, feet flat. */
export const lie: Pose = {
  ...body([0, 0.115, 0], [-90, 0, 0], [0, 0, 0], [8, 0, 0]),
  foot: [0.15, 0.44, 4],
};
export const lieStraight: Pose = {
  ...body([0, 0.115, 0], [-90, 0, 0], [0, 0, 0], [8, 0, 0]),
  foot: [0.1, 0.87, 6, 0, -70],
};
export const bridge: Pose = {
  ...body([0, 0.34, 0.06], [-117, 0, 0], [6, 0, 0], [26, 0, 0]),
  foot: [0.15, 0.44, 4],
};

/** Sitting on the floor, legs in front. */
export const sit: Pose = {
  ...body([0, 0.12, -0.1], [-8, 0, 0], [8, 0, 0]),
  foot: [0.2, 0.72, 8, 0, -60],
};

/** Straight body on hands and toes. */
export const plank: Pose = {
  ...body([0, 0.485, -0.06], [75, 0, 0], [0, 0, 0], [-8, 0, 0]),
  foot: [0.08, -1, 0, 0, 62],
};
export const plankLow: Pose = {
  ...body([0, 0.235, -0.05], [86, 0, 0], [0, 0, 0], [-10, 0, 0]),
};

/**
 * Straight legs from hips at `hip`, `up` degrees from hanging straight down. A foot led from one end to
 * the other cuts the corner and the knees bend: give a few angles in between.
 */
export const straightLegs = ([, y, z]: Point, up: number): Foot => {
  const angle = (up * Math.PI) / 180;
  const cm = (value: number) => Math.round(value * 1000) / 1000;
  return [
    0.07,
    cm(z + 0.004 + LEG * Math.sin(angle)),
    4,
    cm(y - LEG * Math.cos(angle) - ANKLE),
    -Math.max(0, up - 60),
  ];
};
/** From hip to ankle, and from ankle to floor. */
const LEG = 0.862;
const ANKLE = 0.07;

const chest = (x: number, y: number, z: number): Place => ({ chest: [x, y, z] });
const reach = (up: number, out = 0, length = 1): Place => ({ reach: [up, out, length] });
const room = (x: number, y: number, z: number): Place => ({ room: [x, y, z] });

export const at = {
  chest,
  reach,
  room,
  /** The bell on the forearm, hand just under the chin, elbow in front of the ribs. */
  rack: chest(0.13, 0.03, 0.2),
  overhead: reach(179, 4, 1.3),
  /** Straight down beside the leg. */
  side: chest(0.3, -0.59, 0.0),
  /** Straight down from the shoulder, whatever the trunk does. */
  hang: reach(2, 0, 1),
  relaxed: reach(12, 58, 0.97),
  /** Held at the chest with both hands. */
  goblet: chest(0, -0.03, 0.235),
};

/** A hand with nothing in it, held a little out for balance. */
export const freeLeft: Pose = { handL: at.relaxed, palmL: 0, gripL: 0.25 };
export const freeRight: Pose = { handR: at.relaxed, palmR: 0, gripR: 0.25 };
export const freeHands: Pose = { hand: at.relaxed, palm: 0, grip: 0.25 };

/** The bell in the right rack / both racks / locked out. */
export const rackR: Pose = { handR: at.rack, palmR: 5, swingR: 148 };
export const racks: Pose = { hand: at.rack, palm: 5, swing: 148 };
export const topR: Pose = { handR: at.overhead, palmR: 0, swingR: 150 };
export const tops: Pose = { hand: at.overhead, palm: 0, swing: 150 };
export const midR: Pose = { handR: chest(0.21, 0.25, 0.13), palmR: 0, swingR: 150 };
export const mids: Pose = { hand: chest(0.22, 0.25, 0.13), palm: 0, swing: 150 };
export type { Pose };
