import { clamp, lerp } from './math';

export type Range = readonly [low: number, high: number];

/**
 * How far healthy joints move on their own, in degrees (AAOS and similar tables). Planted feet and
 * hands reach a little further under body weight, so ankle and wrist use the loaded values.
 */
export const limits = {
  elevation: [0, 182],
  elbow: [0, 150],
  forearm: [-85, 92],
  wristFlex: [-80, 80],
  wristSide: [-22, 35],
  hipFlex: [-25, 130],
  hipSide: [-30, 52],
  knee: [0, 155],
  ankle: [-55, 40],
  lumbar: [-22, 45],
  thorax: [-22, 40],
  spineSide: [-32, 32],
  spineTurn: [-45, 45],
  neck: [-60, 55],
} as const satisfies Record<string, Range>;

export type LimitedJoint = keyof typeof limits;

/** Turning the upper arm: the higher the arm, the less it turns in and the more it turns out. */
export function shoulderTurnRange(elevation: number): Range {
  return [
    // About 70° in at shoulder height, little with the arm overhead.
    elevation < 90
      ? lerp(-80, -70, clamp(elevation / 90, 0, 1))
      : lerp(-70, -20, clamp((elevation - 90) / 80, 0, 1)),
    // Overhead the elbow can also point forward, as in a chin-up.
    elevation < 90
      ? lerp(70, 98, clamp(elevation / 90, 0, 1))
      : lerp(98, 160, clamp((elevation - 100) / 60, 0, 1)),
  ];
}

/**
 * How far the upper arm may go behind the shoulders, in degrees past the line that runs diagonally out
 * and back from the shoulder. Up to shoulder height it goes straight back (45) and, hanging, a little
 * behind the back; higher it stops at that line, or the elbows would meet behind the neck. Straight up
 * it leans a little over the head.
 */
export const armBehindRange = (elevation: number): Range => [
  -180,
  elevation < 120
    ? lerp(50, 0, clamp((elevation - 80) / 40, 0, 1))
    : lerp(0, 20, clamp((elevation - 120) / 40, 0, 1)),
];

/** 0 inside the range, growing with the square of the distance outside it. */
export function strain(value: number, [low, high]: Range, softness: number): number {
  if (value < low) return ((low - value) / softness) ** 2;
  if (value > high) return ((value - high) / softness) ** 2;
  return 0;
}
