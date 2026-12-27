import { Euler, Matrix4, Quaternion, Vector3 } from 'three';

export const DEG = Math.PI / 180;

export const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

export const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

export const lerp = (from: number, to: number, share: number) => from + (to - from) * share;

/**
 * A limb's length on its way to `longest`. Close to straight, a hair of length is centimetres of
 * elbow or knee: without this the joint snaps shut in one frame.
 */
export const eased = (length: number, longest: number, soft: number) =>
  length <= longest - soft ? length : longest - soft * Math.exp(-(length - longest + soft) / soft);

/** Right-handed frame with x along `direction` and y toward `side`. */
function frame(direction: Vector3, side: Vector3): Matrix4 {
  const x = direction.clone().normalize();
  const z = vec().crossVectors(x, side).normalize();
  return new Matrix4().makeBasis(x, vec().crossVectors(z, x), z);
}

/** The rotation that takes one (direction, side) pair to another. */
export function align(
  fromDirection: Vector3,
  fromSide: Vector3,
  toDirection: Vector3,
  toSide: Vector3,
): Quaternion {
  const back = frame(fromDirection, fromSide).transpose();
  return new Quaternion().setFromRotationMatrix(frame(toDirection, toSide).multiply(back));
}

/** Degrees: bend forward, bend to the side, turn. */
export const bend = (forward = 0, side = 0, turn = 0) =>
  new Quaternion().setFromEuler(new Euler(forward * DEG, turn * DEG, side * DEG, 'YXZ'));

/** Rotation about one axis, in degrees. */
export const spin = (axis: Vector3, degrees: number) =>
  new Quaternion().setFromAxisAngle(axis, degrees * DEG);

/** Signed angle in degrees from `a` to `b`, seen along `axis`. */
export const turnBetween = (a: Vector3, b: Vector3, axis: Vector3) =>
  Math.atan2(vec().crossVectors(a, b).dot(axis), a.dot(b)) / DEG;

/** `v` without its part along the unit vector `axis`. */
export const without = (v: Vector3, axis: Vector3) => v.clone().addScaledVector(axis, -v.dot(axis));

/**
 * A repeating curve through keyframes (monotone cubic): it passes moving keys without stopping,
 * rests at the ends of a movement and never overshoots them.
 */
export function cycle(
  times: readonly number[],
  values: readonly number[],
  time: number,
  duration: number,
): number {
  const count = times.length;
  if (count === 1) return values[0] ?? 0;
  const wrap = (k: number) => ((k % count) + count) % count;
  const value = (k: number) => values[wrap(k)] ?? 0;
  const at = (k: number) => (times[wrap(k)] ?? 0) + Math.floor(k / count) * duration;
  const span = (k: number) => at(k + 1) - at(k);
  const slope = (k: number) => (value(k + 1) - value(k)) / span(k);
  const tangent = (k: number) => {
    const before = slope(k - 1);
    const after = slope(k);
    if (before * after <= 0) return 0;
    const w1 = 2 * span(k) + span(k - 1);
    const w2 = span(k) + 2 * span(k - 1);
    return (w1 + w2) / (w1 / before + w2 / after);
  };
  let i = -1;
  for (let k = 0; k < count; k++) if (time >= at(k)) i = k;
  const h = span(i);
  const u = (time - at(i)) / h;
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    value(i) * (2 * u3 - 3 * u2 + 1) +
    value(i + 1) * (3 * u2 - 2 * u3) +
    h * tangent(i) * (u3 - 2 * u2 + u) +
    h * tangent(i + 1) * (u3 - u2)
  );
}
