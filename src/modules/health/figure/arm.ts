// One arm, always worked out as a left arm in the chest's own frame (the right arm is mirrored).
// Given where the hand is, it finds how a person would hold the elbow, shoulder and forearm.
import { Euler, Quaternion, Vector3 } from 'three';

import { armBehindRange, limits, shoulderTurnRange, strain } from './limits';
import { clamp, DEG, eased, lerp, turnBetween, vec, without } from './math';

/** What fixes the hand's rotation. */
export type HandHold =
  /** Free: only the forearm's rotation is chosen. */
  | { kind: 'free'; palm: number; wrist: number }
  /** Around a handle: `thumb` points along it, and `give` (0–1) says how much the hand may tilt. */
  | { kind: 'handle'; thumb: Vector3; give: number }
  /** Flat on a surface. */
  | { kind: 'planted'; thumb: Vector3; palm: Vector3 };

/** A round limb between two joints, in the chest's frame. */
export type Rod = { from: Vector3; to: Vector3; thick: number };

export type ArmTask = {
  /** The middle of the grip. */
  grip: Vector3;
  hand: HandHold;
  /** Gravity. */
  down: Vector3;
  /** 0 = empty hand, 1 = a heavy weight: it pulls the elbow under (or over) the hand. */
  load: number;
  /** The weight hangs from the hand instead of resting on it. */
  hangs?: boolean;
  /** The elbows are held up in front (front squat). */
  elbowsUp?: boolean;
  /** The weight goes behind the head: the elbows point up, no wider than the shoulders. */
  behind?: boolean;
  /** The shoulder pulled up, in degrees. */
  shrug?: number;
  /** Thighs and shins: the arm goes around them. */
  legs?: readonly Rod[];
  /** How high above the floor the chest is; an elbow lies on the floor, not in it. */
  high?: number;
};

export type ArmAngles = {
  elevation: number;
  /** How far the upper arm is behind the shoulders (`armBehindRange`). */
  armBehind: number;
  shoulderTurn: number;
  elbow: number;
  forearm: number;
  wristSide: number;
  wristFlex: number;
};

export type ArmPose = {
  collarbone: Quaternion;
  blade: Quaternion;
  bladeAt: Vector3;
  shoulder: Vector3;
  elbow: Vector3;
  wrist: Vector3;
  /** Directions: upper arm, forearm, and the side the elbow folds toward. */
  upper: Vector3;
  fore: Vector3;
  fold: Vector3;
  /** The hand: along the fingers, toward the thumb, out of the palm. */
  fingers: Vector3;
  thumb: Vector3;
  palm: Vector3;
  angles: ArmAngles;
  /** How unnatural it is; the lowest wins. */
  cost: number;
};

/** Offsets at rest, relative to the chest joint. */
export type ArmShape = {
  collarbone: Vector3;
  blade: Vector3;
  shoulder: Vector3;
  upper: number;
  fore: number;
  /** The grip seen from the wrist: along the fingers, toward the thumb, out of the palm. */
  grip: readonly [number, number, number];
};

const DOWN = vec(0, -1, 0);
const OUT = vec(1, 0, 0);
const FORWARD = vec(0, 0, 1);
/** Square to the line that runs out and back from the shoulder. */
const DIAGONAL = vec(1, 0, 1).normalize();
/** Fully stretched, minus a hair, so the elbow always knows which way it folds. */
export const STRETCH = 0.9985;
/** An elbow locks gently over this much of the arm's length, in metres. */
const SOFT_LOCK = 0.008;
const MAX_ELBOW = 148;
/** Where the trunk is, for keeping the arm out of it: half width, half depth, bottom and top. */
const TRUNK = { x: 0.215, z: 0.165, bottom: -0.62, top: 0.36 };
/** The head with the thickness of an arm around it: its middle and half its width, height and depth. */
const HEAD = { x: 0, y: 0.48, z: 0.065, wide: 0.125, tall: 0.17, deep: 0.145 };

/** Where a point between elbow and wrist is in the head: below 1 is inside (squared). */
const lengthIn = (head: typeof HEAD, elbow: Vector3, wrist: Vector3, share: number) =>
  ((lerp(elbow.x, wrist.x, share) - head.x) / head.wide) ** 2 +
  ((lerp(elbow.y, wrist.y, share) - head.y) / head.tall) ** 2 +
  ((lerp(elbow.z, wrist.z, share) - head.z) / head.deep) ** 2;

/** How near to the middle of the body an elbow comes. */
const MIDLINE = 0.06;

/** An elbow this far from the middle is right in front of (or above) its shoulder. */
const SHOULDER_WIDE = 0.18;

/** Half the thickness of a forearm. */
const ARM_THICK = 0.035;

/** How far a point is from the line between two joints. */
export function fromRod(point: Vector3, from: Vector3, to: Vector3): number {
  const along = to.clone().sub(from);
  const share = clamp(point.clone().sub(from).dot(along) / along.lengthSq(), 0, 1);
  return along.multiplyScalar(share).add(from).distanceTo(point);
}

/** Half the thickness of an elbow. */
const ELBOW_ROOM = 0.05;

/**
 * How far the shoulders are drawn back, in degrees at the collarbone. The scanned body rests with them
 * rolled forward; someone who trains sets them back over the ribs and keeps them there under a weight. A reach in front takes collarbone and blade along only a little.
 */
const SET = { back: 15, collarbone: 5, blade: 4 };
/** With the hands on the floor the arms push the ribs up instead: the shoulders come forward. */
const PUSHING = { back: 0, collarbone: 13, blade: 9 };

/**
 * Shoulder blade and collarbone for an upper arm that points along `upper`. The blade turns about
 * one degree for every two of the arm (the scapulohumeral rhythm), from about 30° on.
 */
export function girdle(shape: ArmShape, upper: Vector3, pushing = false, shrug = 0) {
  const set = pushing ? PUSHING : SET;
  const elevation = Math.acos(clamp(-upper.y, -1, 1)) / DEG;
  const up = clamp((elevation - 28) / 2.75, 0, 54);
  const forward = clamp(upper.z, -0.6, 1) * clamp((elevation - 10) / 50, 0, 1);
  const collarbone = new Quaternion().setFromEuler(
    new Euler(0, (set.back - forward * set.collarbone) * DEG, (up * 0.36 + shrug) * DEG, 'YXZ'),
  );
  const blade = new Quaternion()
    .setFromEuler(
      new Euler(
        -up * 0.16 * DEG,
        -forward * set.blade * DEG,
        (up * 0.64 - shrug * 0.8) * DEG,
        'YXZ',
      ),
    )
    .premultiply(collarbone);
  const bladeAt = shape.blade.clone().applyQuaternion(collarbone).add(shape.collarbone);
  const shoulder = shape.shoulder.clone().applyQuaternion(blade).add(bladeAt);
  return { collarbone, blade, bladeAt, shoulder };
}

/** An arm reaching forward and out, where swivel 0 lets the elbow hang. */
const REACHING = vec(0.6, -0.35, 0.72).normalize();
const HANGING_ELBOW = without(vec(0.25, -1, -0.12), REACHING).normalize();

/**
 * Where swivel 0 puts the elbow for an arm along `line`. Carried over from the reaching arm, so it
 * changes smoothly for every direction an arm can point in; it only breaks behind the back.
 */
const elbowSide = (line: Vector3) =>
  HANGING_ELBOW.clone().applyQuaternion(new Quaternion().setFromUnitVectors(REACHING, line));

/** The hand's axes for a forearm direction. */
function handAxes(hand: HandHold, upper: Vector3, fore: Vector3, fold: Vector3 | null) {
  if (hand.kind === 'planted') {
    return {
      fingers: vec().crossVectors(hand.thumb, hand.palm),
      thumb: hand.thumb.clone(),
      palm: hand.palm.clone(),
    };
  }
  if (hand.kind === 'free') {
    const across = fold ? vec().crossVectors(upper, fold).normalize() : vec(-1, 0, 0);
    const palm = without(across, fore)
      .normalize()
      .applyAxisAngle(fore, -hand.palm * DEG);
    const thumb = vec().crossVectors(palm, fore);
    const fingers = fore.clone();
    if (!hand.wrist) return { fingers, thumb, palm };
    fingers.applyAxisAngle(thumb, -hand.wrist * DEG);
    return { fingers, thumb, palm: vec().crossVectors(fingers, thumb) };
  }
  const thumb = hand.thumb
    .clone()
    .addScaledVector(fore, -hand.give * fore.dot(hand.thumb))
    .normalize();
  const fingers = without(fore, thumb).normalize();
  return { fingers, thumb, palm: vec().crossVectors(fingers, thumb) };
}

function anglesOf(
  upper: Vector3,
  fore: Vector3,
  fold: Vector3,
  hand: { fingers: Vector3; thumb: Vector3; palm: Vector3 },
): ArmAngles {
  // The upper arm's own turn is measured from an arm held out to the side, folding forward.
  const reference = FORWARD.clone().applyQuaternion(
    new Quaternion().setFromUnitVectors(OUT, upper),
  );
  const neutralPalm = vec().crossVectors(upper, fold).normalize();
  return {
    elevation: Math.acos(clamp(-upper.y, -1, 1)) / DEG,
    armBehind: Math.asin(clamp(-upper.dot(DIAGONAL), -1, 1)) / DEG,
    shoulderTurn: -turnBetween(reference, fold, upper),
    elbow: Math.acos(clamp(upper.dot(fore), -1, 1)) / DEG,
    forearm: -turnBetween(neutralPalm, without(hand.palm, fore).normalize(), fore),
    wristSide: Math.asin(clamp(fore.dot(hand.thumb), -1, 1)) / DEG,
    wristFlex: -turnBetween(without(fore, hand.thumb).normalize(), hand.fingers, hand.thumb),
  };
}

/** How the upper arm likes to be turned: a little out, more so overhead and in front. */
function easyTurn(elevation: number, upper: Vector3) {
  const overhead = clamp((elevation - 60) / 110, 0, 1);
  const inFront = Math.max(0, upper.z) * clamp(1 - Math.max(0, elevation - 90) / 60, 0, 1);
  return lerp(5, 70, overhead) + 35 * inFront;
}

function costOf(task: ArmTask, angles: ArmAngles, elbow: Vector3, wrist: Vector3, upper: Vector3) {
  const { elevation, armBehind, shoulderTurn, forearm, wristSide, wristFlex } = angles;
  const forced = task.hand.kind === 'free' ? 0 : forearm;
  let cost =
    0.55 * ((shoulderTurn - easyTurn(elevation, upper)) / 70) ** 2 +
    40 * strain(shoulderTurn, shoulderTurnRange(elevation), 20) +
    40 * strain(armBehind, armBehindRange(elevation), 20) +
    0.5 * (forced / 75) ** 2 +
    10 * strain(forearm, limits.forearm, 20) +
    0.35 * (wristSide / 20) ** 2 +
    8 * strain(wristSide, limits.wristSide, 12) +
    4 * strain(wristFlex, limits.wristFlex, 20) +
    // Holding the arm up is work: when the hand allows it, the elbow hangs.
    1.1 * (1 - Math.cos(elevation * DEG));
  // The arm goes around the trunk, not through it.
  for (const point of [elbow, elbow.clone().lerp(wrist, 0.45)]) {
    if (point.y < TRUNK.bottom || point.y > TRUNK.top) continue;
    const inside = (point.x / TRUNK.x) ** 2 + ((point.z - 0.01) / TRUNK.z) ** 2;
    if (inside < 1.25) cost += 9 * (1.25 - inside);
  }
  // Nor does the forearm go through the face.
  for (const share of [0.15, 0.4, 0.65, 0.9]) {
    const near = lengthIn(HEAD, elbow, wrist, share);
    if (near < 1) cost += 6 * (1 - near);
  }
  for (const { from, to, thick } of task.legs ?? []) {
    for (const share of [0, 0.25, 0.5, 0.75, 1]) {
      const sunk = thick + ARM_THICK - fromRod(elbow.clone().lerp(wrist, share), from, to);
      if (sunk > 0) cost += 25 * (sunk / 0.04) ** 2;
    }
  }
  if (task.high !== undefined) {
    const sunk = ELBOW_ROOM - (task.high - elbow.dot(task.down));
    if (sunk > 0) cost += 25 * (sunk / ELBOW_ROOM) ** 2;
  }
  // Two elbows never pass each other in front of the chest or the face.
  if (elbow.z > 0 && elbow.x < MIDLINE) cost += 30 * ((MIDLINE - elbow.x) / MIDLINE) ** 2;
  // A bar on the front of the shoulders: the elbows point forward and keep it from rolling off.
  if (task.elbowsUp) return cost + 6 * (Math.max(0, 0.32 - elbow.z) / 0.1) ** 2;
  // Behind the head the elbow cannot be under the weight: the upper arm stays up beside the ear.
  if (task.behind) return cost + 3 * (Math.max(0, elbow.x - SHOULDER_WIDE) / 0.05) ** 2;
  // Under a weight the elbow stays in line with the hand, which spares the shoulder.
  if (task.load) {
    // Pulled up to the chin the elbows end level with it, not over the head.
    if (task.hangs) cost += task.load * 0.002 * Math.max(0, elevation - 95) ** 2;
    const lever = without(elbow.clone().sub(task.grip), task.down).lengthSq();
    cost += (task.load * 1.1 * lever) / 0.03;
    // A weight held up rests on the forearm, so the elbow belongs under it; one that hangs is
    // pulled from above, the elbow first.
    const above = task.grip.clone().sub(elbow).dot(task.down);
    cost += task.load * (task.hangs ? 30 * Math.max(0, -above) : 9 * Math.max(0, above));
  }
  return cost;
}

/** One way to do the task; `swivel` turns the elbow around the line from shoulder to wrist. */
export function holdArm(shape: ArmShape, task: ArmTask, swivel: number): ArmPose {
  const shortest = Math.sqrt(
    shape.upper ** 2 +
      shape.fore ** 2 -
      2 * shape.upper * shape.fore * Math.cos((180 - MAX_ELBOW) * DEG),
  );
  const longest = (shape.upper + shape.fore) * STRETCH;
  const pushing = task.hand.kind === 'planted';
  const { shrug } = task;
  let upper = task.grip
    .clone()
    .sub(girdle(shape, DOWN, pushing, shrug).shoulder)
    .normalize();
  let fore = upper.clone();
  let fold: Vector3 | null = null;
  let joint = girdle(shape, upper, pushing, shrug);
  let hand = handAxes(task.hand, upper, fore, fold);
  let elbow = vec();
  let wrist = vec();
  // The shoulder follows the arm and the wrist follows the forearm, so settle them together.
  for (let pass = 0; pass < 5; pass++) {
    joint = girdle(shape, upper, pushing, shrug);
    hand = handAxes(task.hand, upper, fore, fold);
    wrist = task.grip
      .clone()
      .addScaledVector(hand.fingers, -shape.grip[0])
      .addScaledVector(hand.thumb, -shape.grip[1])
      .addScaledVector(hand.palm, -shape.grip[2]);
    const line = wrist.clone().sub(joint.shoulder);
    const wanted = line.length();
    const length = Math.max(shortest, eased(wanted, longest, SOFT_LOCK));
    line.normalize();
    if (length !== wanted) wrist = joint.shoulder.clone().addScaledVector(line, length);
    const along = (shape.upper ** 2 - shape.fore ** 2 + length ** 2) / (2 * length);
    const aside = Math.sqrt(Math.max(shape.upper ** 2 - along ** 2, 0));
    const out = elbowSide(line).applyAxisAngle(line, swivel * DEG);
    elbow = joint.shoulder.clone().addScaledVector(line, along).addScaledVector(out, aside);
    upper = elbow.clone().sub(joint.shoulder).normalize();
    fore = wrist.clone().sub(elbow).normalize();
    // Away from the elbow's tip; also right for a straight arm, where the forearm itself says little.
    fold = without(out.clone().negate(), upper).normalize();
  }
  const folded = fold ?? FORWARD.clone();
  const angles = anglesOf(upper, fore, folded, hand);
  return {
    ...joint,
    ...hand,
    elbow,
    wrist,
    upper,
    fore,
    fold: folded,
    angles,
    cost: costOf(task, angles, elbow, wrist, upper),
  };
}

const CHOICES = 36;
const STEP = 360 / CHOICES;
/** The elbow may move this many choices between two moments. */
const NEIGHBOURS = 4;

const ring = (index: number, count: number) => ((index % count) + count) % count;

/** The cheapest closed path through `costs[moment][choice]` that starts and ends at `start`. */
function cheapestFrom(costs: readonly (readonly number[])[], start: number) {
  const moments = costs.length;
  let totals = Array.from({ length: CHOICES }, (_, i) =>
    i === start ? (costs[0]?.[i] ?? 0) : Number.POSITIVE_INFINITY,
  );
  const cameFrom: number[][] = [];
  for (let t = 1; t <= moments; t++) {
    const previous = totals;
    const from = new Array<number>(CHOICES).fill(0);
    totals = Array.from({ length: CHOICES }, (_, i) => {
      let best = Number.POSITIVE_INFINITY;
      for (let shift = -NEIGHBOURS; shift <= NEIGHBOURS; shift++) {
        const j = ring(i + shift, CHOICES);
        const total = (previous[j] ?? best) + ((shift * STEP) / 16) ** 2 * 0.5;
        if (total < best) {
          best = total;
          from[i] = j;
        }
      }
      return best + (t < moments ? (costs[t]?.[i] ?? 0) : 0);
    });
    cameFrom.push(from);
  }
  const path = new Array<number>(moments).fill(start);
  let at = start;
  for (let t = moments; t > 0; t--) {
    at = cameFrom[t - 1]?.[at] ?? at;
    path[t - 1] = at;
  }
  return { total: totals[start] ?? Number.POSITIVE_INFINITY, path };
}

/**
 * The elbow's swivel through a whole repetition: every moment is scored for every swivel, then the
 * cheapest path that also moves smoothly wins. This is what lets a new exercise name only where the
 * hands go.
 */
export function elbowPath(shape: ArmShape, tasks: readonly ArmTask[]): number[] {
  const costs = tasks.map((task) =>
    Array.from({ length: CHOICES }, (_, i) => holdArm(shape, task, i * STEP - 180).cost),
  );
  const first = costs[0] ?? [];
  // The best start alone is not enough: hanging from a bar the elbows may point back for less, but
  // then they have to cross in front of the face to get to the ribs. So every low point is tried.
  const starts = first
    .map((cost, index) => ({ cost, index }))
    .filter(
      ({ cost, index }) =>
        cost <= (first[ring(index - 1, CHOICES)] ?? cost) &&
        cost <= (first[ring(index + 1, CHOICES)] ?? cost),
    )
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 6);
  let best = { total: Number.POSITIVE_INFINITY, path: tasks.map(() => 0) };
  for (const { index } of starts) {
    const candidate = cheapestFrom(costs, index);
    if (candidate.total < best.total) best = candidate;
  }
  return smooth(refine(shape, tasks, unwrap(best.path.map((i) => i * STEP - 180))));
}

/** No jumps of a full turn between neighbours. */
function unwrap(degrees: readonly number[]): number[] {
  const out: number[] = [];
  for (const value of degrees) {
    const last = out.at(-1) ?? value;
    out.push(value + 360 * Math.round((last - value) / 360));
  }
  return out;
}

/** Finds the low point between the coarse choices. */
function refine(shape: ArmShape, tasks: readonly ArmTask[], path: readonly number[]): number[] {
  return path.map((swivel, i) => {
    const task = tasks[i];
    if (!task) return swivel;
    const [left, middle, right] = [-5, 0, 5].map((d) => holdArm(shape, task, swivel + d).cost);
    if (left === undefined || middle === undefined || right === undefined) return swivel;
    const curve = left - 2 * middle + right;
    return curve > 1e-6 ? swivel + clamp((5 * (left - right)) / (2 * curve), -5, 5) : swivel;
  });
}

function smooth(path: readonly number[]): number[] {
  const count = path.length;
  const first = path[0] ?? 0;
  const turns = 360 * Math.round(((path[count - 1] ?? 0) - first) / 360);
  let out = [...path];
  for (let pass = 0; pass < 3; pass++) {
    const now = out;
    out = now.map((value, i) => {
      const before = i > 0 ? (now[i - 1] ?? value) : (now[count - 1] ?? value) - turns;
      const after = i < count - 1 ? (now[i + 1] ?? value) : (now[0] ?? value) + turns;
      return 0.5 * value + 0.25 * (before + after);
    });
  }
  return out;
}
