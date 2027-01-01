/** x to the figure's left, y up, z forward; metres. */
export type Point = readonly [number, number, number];

/**
 * Where a hand goes.
 * `chest`: from the point between the shoulders, moving with the trunk (x = outward for one hand).
 * `reach`: a direction in the room from the shoulder: [degrees up from hanging, degrees outward,
 * share of the arm's length]; 0.98 and more (0.93 under a weight) locks the elbow. `room`: a fixed point in the room.
 */
export type Place =
  | { chest: Point }
  | { reach: readonly [up: number, out?: number, length?: number] }
  | { room: Point };

/** x, z, toes outward (degrees), height, heel up (degrees). */
export type Foot = readonly [x: number, z: number, turn: number, height?: number, heelUp?: number];

/** One side can differ from the other: the plain key is for both, `L` / `R` win over it. */
type Sided<Name extends string, Value> = Partial<Record<Name | `${Name}L` | `${Name}R`, Value>>;

/** One moment of a movement. What a key leaves out keeps its value from the key before. */
export type Key = {
  /** Seconds from the start of the repetition. */
  t: number;
  /** Middle of the hips in the room. */
  hip?: Point;
  /** Hips and trunk, degrees: forward, to the side, turned. */
  pelvis?: Point;
  spine?: Point;
  head?: Point;
  /** Both hands on one thing. */
  both?: Place;
  /** Where the handle of a weight is that the hands pass on or let go of; else it stays in the hand. */
  passed?: Point;
  /** How hard the muscles work, 0–1; they light up with it. */
  effort?: number;
} & Sided<'hand', Place> &
  /** Forearm: 0 = palms facing each other, + = palms up, − = palms down. */
  Sided<'palm', number> &
  Sided<'wrist', number> &
  /** The shoulder pulled up toward the ear, degrees at the collarbone. */
  Sided<'shrug', number> &
  /** 0 = open hand, 1 = closed around a handle. */
  Sided<'grip', number> &
  /** How far the weight has swung around the handle: 0 in line with the arm, 150 on the forearm. */
  Sided<'swing', number> &
  /** Planted hands: fingers turned out, degrees. */
  Sided<'fingers', number> &
  Sided<'foot', Foot> &
  /** Knee out over (+) or inside (−) the toes, degrees. */
  Sided<'knee', number> &
  /** Share of the body the foot carries. */
  Sided<'weight', number>;

export type GearKind = 'kettlebell' | 'dumbbell' | 'barbell' | 'plate' | 'bar' | 'none';

/** A thing in the room: `at` is the middle of its top (bench, box) or of the bar. */
export type Prop = {
  kind: 'bench' | 'box' | 'bar' | 'mat';
  at: Point;
  size?: Point;
  turn?: number;
};

export type Move = {
  /** Seconds for one repetition. */
  duration: number;
  keys: readonly Key[];
  gear?: GearKind;
  /**
   * `one`: a weight in each hand listed in `hands`. `handle`: both hands side by side on one handle.
   * `horns`: both hands on the sides of a handle. `wide`: both hands on a long bar.
   */
  hold?: 'one' | 'handle' | 'horns' | 'wide';
  hands?: 'L' | 'R' | 'LR' | '';
  /** Half the distance between the hands on a long bar. */
  width?: number;
  /** The elbows are held up in front of a bar on the shoulders. */
  elbowsUp?: boolean;
  /** Palms up on the bar. */
  under?: boolean;
  /** Held by the horns with the ball above the hands, as in a halo. */
  upsideDown?: boolean;
  /**
   * The weight goes behind the head: the elbows stay up, as wide as the shoulders. Held by the horns,
   * the ball is behind the forearms and not in front of them.
   */
  behind?: boolean;
  /** Hands flat on the floor or a bench. */
  planted?: boolean;
  /** The weight always hangs straight down (rows, carries). */
  hangs?: boolean;
  /** The elbow leads and the hand hangs from it, while the weight still swings (high pull). */
  pulls?: boolean;
  /** How much the body balances over its feet; 0 for lying, hanging and kneeling work. */
  balance?: number;
  /** Knees stay straight: the hips follow the feet (planks, push-ups). */
  straightLegs?: boolean;
  props?: readonly Prop[];
  /** Degrees around the figure where it is seen best, if the side of its muscles is not (`bestTurn`). */
  seenFrom?: number;
  /**
   * The two moments that show it in two drawings, in seconds: where it starts and where it ends. Without it
   * they are the first key and the one farthest from it, which is wrong for a movement that begins at its end.
   */
  ends?: readonly [start: number, end: number];
};

/**
 * Worked out once per movement: elbow swivel per arm, evenly spaced through the repetition, and the
 * hip shift that keeps the balance, one for every key.
 */
export type Tracks = {
  swivelL: readonly number[];
  swivelR: readonly number[];
  shiftX: readonly number[];
  shiftZ: readonly number[];
};

export type BodyData = {
  count: number;
  low: Point;
  high: Point;
  bones: readonly string[];
  joints: Record<string, Point>;
  muscles: readonly string[];
  positions: string;
  normals: string;
  uvs: string;
  faces: string;
  skinIndices: string;
  skinWeights: string;
};
