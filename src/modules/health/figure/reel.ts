// A repetition worked out once and then only played: the rig makes thousands of small objects for one
// pose, which on every frame of a long set would keep the phone warm.
import { Quaternion, Vector3 } from 'three';

import type { BodyPose, BonePose, HeldGear, Rig } from './rig';
import type { Move, Tracks } from './types';

/** What the scene needs of a pose. */
export type ShownPose = Pick<BodyPose, 'bones' | 'gear' | 'effort'>;

const PER_SECOND = 60;
/** Long, slow movements (a get-up takes 14 seconds) are kept in fewer steps. */
const MOST = 480;
const PER_BONE = 7;
const PER_GEAR = 9;

export class Reel {
  private readonly count: number;
  private readonly known: Uint8Array;
  private readonly bones: Float32Array;
  private readonly gears: Float32Array;
  private readonly efforts: Float32Array;
  private readonly boneList: readonly BonePose[];
  /** The same objects every time, filled again for each frame. */
  private readonly shown: ShownPose;

  constructor(
    private readonly rig: Rig,
    private readonly move: Move,
    private readonly tracks: Tracks,
    private readonly kg: number,
  ) {
    const first = rig.pose(move, 0, tracks, kg);
    this.count = Math.max(2, Math.min(MOST, Math.ceil(move.duration * PER_SECOND)));
    this.known = new Uint8Array(this.count);
    this.bones = new Float32Array(this.count * first.bones.size * PER_BONE);
    this.gears = new Float32Array(this.count * first.gear.length * PER_GEAR);
    this.efforts = new Float32Array(this.count);
    const bones = new Map<string, BonePose>();
    for (const name of first.bones.keys()) {
      bones.set(name, { at: new Vector3(), turn: new Quaternion() });
    }
    this.boneList = [...bones.values()];
    const gear = first.gear.map((item): HeldGear => ({
      ...item,
      at: item.at.clone(),
      axis: item.axis.clone(),
      down: item.down.clone(),
    }));
    this.shown = { bones, gear, effort: first.effort };
    this.keep(0, first);
  }

  /** The pose at a moment, between the two steps around it. Good until the next call. */
  at(time: number): ShownPose {
    const { count, bones, gears, shown } = this;
    const share = time / this.move.duration;
    const place = (share - Math.floor(share)) * count;
    const a = Math.floor(place) % count;
    const b = (a + 1) % count;
    const u = place - Math.floor(place);
    this.work(a);
    this.work(b);
    const size = this.boneList.length * PER_BONE;
    let i = a * size;
    let k = b * size;
    const between = (list: Float32Array, offset: number) => {
      const from = list[i + offset] ?? 0;
      return from + ((list[k + offset] ?? 0) - from) * u;
    };
    for (const { at, turn } of this.boneList) {
      at.set(between(bones, 0), between(bones, 1), between(bones, 2));
      let same = 0;
      for (let n = 3; n < PER_BONE; n++) same += (bones[i + n] ?? 0) * (bones[k + n] ?? 0);
      // A turn and its negative are the same turn; mix the two that are close.
      const v = same < 0 ? -u : u;
      turn
        .set(
          (bones[i + 3] ?? 0) * (1 - u) + (bones[k + 3] ?? 0) * v,
          (bones[i + 4] ?? 0) * (1 - u) + (bones[k + 4] ?? 0) * v,
          (bones[i + 5] ?? 0) * (1 - u) + (bones[k + 5] ?? 0) * v,
          (bones[i + 6] ?? 0) * (1 - u) + (bones[k + 6] ?? 0) * v,
        )
        .normalize();
      i += PER_BONE;
      k += PER_BONE;
    }
    i = a * shown.gear.length * PER_GEAR;
    k = b * shown.gear.length * PER_GEAR;
    for (const { at, axis, down } of shown.gear) {
      at.set(between(gears, 0), between(gears, 1), between(gears, 2));
      axis.set(between(gears, 3), between(gears, 4), between(gears, 5)).normalize();
      down.set(between(gears, 6), between(gears, 7), between(gears, 8)).normalize();
      i += PER_GEAR;
      k += PER_GEAR;
    }
    const effort = this.efforts[a] ?? 0;
    shown.effort = effort + ((this.efforts[b] ?? 0) - effort) * u;
    return shown;
  }

  private work(step: number) {
    if (this.known[step]) return;
    const time = (this.move.duration * step) / this.count;
    this.keep(step, this.rig.pose(this.move, time, this.tracks, this.kg));
  }

  private keep(step: number, pose: BodyPose) {
    let i = step * pose.bones.size * PER_BONE;
    for (const { at, turn } of pose.bones.values()) {
      at.toArray(this.bones, i);
      turn.toArray(this.bones, i + 3);
      i += PER_BONE;
    }
    i = step * pose.gear.length * PER_GEAR;
    for (const { at, axis, down } of pose.gear) {
      at.toArray(this.gears, i);
      axis.toArray(this.gears, i + 3);
      down.toArray(this.gears, i + 6);
      i += PER_GEAR;
    }
    this.efforts[step] = pose.effort;
    this.known[step] = 1;
  }
}
