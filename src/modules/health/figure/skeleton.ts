// The resting body: where joints are, how long segments are, how hands and feet sit on them.
import { Vector3 } from 'three';

import type { ArmShape } from './arm';
import { vec, without } from './math';
import type { BodyData } from './types';

export type Side = 'L' | 'R';
export const sides: readonly Side[] = ['L', 'R'];
export const outward = (side: Side) => (side === 'L' ? 1 : -1);

export type Limb = {
  upperArm: Vector3;
  foreArm: Vector3;
  thigh: Vector3;
  shin: Vector3;
  thighLength: number;
  shinLength: number;
  fingers: Vector3;
  thumb: Vector3;
  palm: Vector3;
  grip: readonly [number, number, number];
  /** The side the elbow folds toward. */
  fold: Vector3;
};

export type Skeleton = {
  joint: (name: string) => Vector3;
  limb: Record<Side, Limb>;
  arm: ArmShape;
};

export function readSkeleton(data: Pick<BodyData, 'joints'>): Skeleton {
  const joints = new Map(Object.entries(data.joints).map(([name, at]) => [name, vec(...at)]));
  const joint = (name: string): Vector3 => {
    const found = joints.get(name);
    if (!found) throw new Error(`The body has no joint "${name}".`);
    return found;
  };
  const between = (from: string, to: string) => joint(to).clone().sub(joint(from));

  const limbOf = (side: Side): Limb => {
    const at = (name: string) => `${name}${side}`;
    const wrist = joint(at('hand'));
    const fingers = between(at('hand'), at('f31')).normalize();
    const thumb = without(between(at('f51'), at('f21')), fingers).normalize();
    const palm = vec().crossVectors(fingers, thumb).multiplyScalar(outward(side));
    const knuckles = ['f21', 'f31', 'f41', 'f51']
      .reduce((sum, name) => sum.add(joint(at(name))), vec())
      .multiplyScalar(0.25);
    const grip = knuckles.sub(wrist).addScaledVector(fingers, -0.012).addScaledVector(palm, 0.03);
    const upperArm = between(at('arm'), at('fore'));
    const foreArm = between(at('fore'), at('hand'));
    const thigh = between(at('thigh'), at('shin'));
    const shin = between(at('shin'), at('foot'));
    return {
      upperArm,
      foreArm,
      thigh,
      shin,
      thighLength: thigh.length(),
      shinLength: shin.length(),
      fingers,
      thumb,
      palm,
      grip: [grip.dot(fingers), grip.dot(thumb), grip.dot(palm)],
      fold: without(foreArm, upperArm.clone().normalize()).normalize(),
    };
  };

  const limb = { L: limbOf('L'), R: limbOf('R') };
  return {
    joint,
    limb,
    arm: {
      collarbone: between('chest', 'clavL'),
      blade: between('clavL', 'scapL'),
      shoulder: between('scapL', 'armL'),
      upper: limb.L.upperArm.length(),
      fore: limb.L.foreArm.length(),
      grip: limb.L.grip,
    },
  };
}

export const BODY_KG = 82;

/**
 * Share of the body's mass per segment and where its centre lies between two joints (de Leva 1996,
 * rounded).
 */
export const segments: readonly (readonly [from: string, to: string, mass: number, at: number])[] =
  [
    ['pelvis', 'spine', 0.112, 0.4],
    ['spine', 'chest', 0.163, 0.5],
    ['chest', 'neck', 0.159, 0.45],
    ['head', 'headTop', 0.069, 0.4],
    ...sides.flatMap(
      (s) =>
        [
          [`arm${s}`, `fore${s}`, 0.027, 0.58],
          [`fore${s}`, `hand${s}`, 0.016, 0.46],
          [`hand${s}`, `f31${s}`, 0.006, 0.8],
          [`thigh${s}`, `shin${s}`, 0.142, 0.41],
          [`shin${s}`, `foot${s}`, 0.043, 0.44],
          [`foot${s}`, `toe${s}`, 0.014, 0.5],
        ] as const,
    ),
  ];
