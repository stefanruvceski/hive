// The body's points in a pose, worked out without a graphics chip: for the drawings on paper and for a
// figurine. Pure; tested through ink.test.ts and statue.test.ts.
import { Matrix4, Vector3 } from 'three';

import type { Shape } from './body-mesh';
import type { ShownPose } from './reel';
import type { BodyData } from './types';

/** Fills `placed` with the place in the room and the normal of each point: six numbers a point. */
export function placeBody(
  data: BodyData,
  { positions, normals, bones, weights }: Shape,
  pose: ShownPose,
  placed: Float32Array,
): void {
  const count = positions.length / 3;
  // Where each bone takes a point: a turn about the joint, then along with it.
  const moves = new Float32Array(data.bones.length * 12);
  const turned = new Matrix4();
  const rest = new Vector3();
  data.bones.forEach((name, b) => {
    const bone = pose.bones.get(name);
    if (!bone) return;
    turned.makeRotationFromQuaternion(bone.turn);
    const e = turned.elements;
    rest.set(...(data.joints[name] ?? [0, 0, 0])).applyMatrix4(turned);
    moves.set(
      [
        e[0],
        e[4],
        e[8],
        bone.at.x - rest.x,
        e[1],
        e[5],
        e[9],
        bone.at.y - rest.y,
        e[2],
        e[6],
        e[10],
        bone.at.z - rest.z,
      ],
      b * 12,
    );
  });
  for (let i = 0; i < count; i += 1) {
    const px = positions[i * 3] ?? 0;
    const py = positions[i * 3 + 1] ?? 0;
    const pz = positions[i * 3 + 2] ?? 0;
    const qx = normals[i * 3] ?? 0;
    const qy = normals[i * 3 + 1] ?? 0;
    const qz = normals[i * 3 + 2] ?? 0;
    let x = 0,
      y = 0,
      z = 0,
      nx = 0,
      ny = 0,
      nz = 0;
    for (let k = i * 4; k < i * 4 + 4; k += 1) {
      const weight = weights[k] ?? 0;
      if (weight === 0) continue;
      const m = (bones[k] ?? 0) * 12;
      const a = moves[m] ?? 0,
        b = moves[m + 1] ?? 0,
        c = moves[m + 2] ?? 0;
      const d = moves[m + 4] ?? 0,
        e = moves[m + 5] ?? 0,
        f = moves[m + 6] ?? 0;
      const g = moves[m + 8] ?? 0,
        h = moves[m + 9] ?? 0,
        j = moves[m + 10] ?? 0;
      x += weight * (a * px + b * py + c * pz + (moves[m + 3] ?? 0));
      y += weight * (d * px + e * py + f * pz + (moves[m + 7] ?? 0));
      z += weight * (g * px + h * py + j * pz + (moves[m + 11] ?? 0));
      nx += weight * (a * qx + b * qy + c * qz);
      ny += weight * (d * qx + e * qy + f * qz);
      nz += weight * (g * qx + h * qy + j * qz);
    }
    placed.set([x, y, z, nx, ny, nz], i * 6);
  }
}
