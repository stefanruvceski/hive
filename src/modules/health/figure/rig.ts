// The whole body as a machine. A movement names where hips, trunk, feet and hands go; elbows,
// shoulder blades, forearm rotation and balance are worked out here, so every exercise moves
// within the limits of a real body.
import { Euler, Quaternion, Vector3 } from 'three';

import { type ArmTask, elbowPath, girdle, type HandHold, holdArm, STRETCH } from './arm';
import { limits } from './limits';
import { align, bend, clamp, DEG, spin, vec, without } from './math';
import {
  BODY_KG,
  outward,
  readSkeleton,
  segments,
  type Side,
  sides,
  type Skeleton,
} from './skeleton';
import { sided, type Timeline, timelineAt } from './timeline';
import type { BodyData, Foot, GearKind, Key, Move, Place, Point, Tracks } from './types';

export type BonePose = { at: Vector3; turn: Quaternion };

/** A weight in the hand: the middle of the grip, the axis of the handle, and where it hangs to. */
export type HeldGear = {
  kind: GearKind;
  at: Vector3;
  axis: Vector3;
  down: Vector3;
  kg: number;
};

export type HandPose = {
  grip: Vector3;
  fingers: Vector3;
  thumb: Vector3;
  palm: Vector3;
  shoulder: Vector3;
  elbow: Vector3;
};

export type BodyPose = {
  bones: Map<string, BonePose>;
  hands: Record<Side, HandPose>;
  gear: HeldGear[];
  effort: number;
  /** Joint angles in degrees, named like `elbowL`; checked against the limits of a real body. */
  angles: Record<string, number>;
  /** How much of the body each foot carries. */
  carried: Record<Side, number>;
};

type Trunk = {
  hip: Vector3;
  pelvis: Quaternion;
  chestAt: Vector3;
  chest: Quaternion;
};

type FootPose = {
  ankle: Vector3;
  foot: Quaternion;
  toes: Quaternion;
  turn: number;
  carried: number;
};

const HIPS = vec(0, 0.94, -0.004);
/** Aims a locked arm a little too far, so that tilting the hand on a handle does not bend it. */
const SPARE = 0.007;
const STANDING: Point = [0, 0.94, 0];
const LEG_STRETCH = 0.9985;
const SAMPLES_PER_SECOND = 12;
const emptyTracks: Tracks = { swivelL: [0], swivelR: [0], shiftX: [], shiftZ: [] };
/** A `reach` this long or longer means a locked elbow; under a weight an arm hangs straight sooner. */
const LOCKED = { free: 0.98, loaded: 0.93 };

/** The size of a kettlebell grows with the cube root of its weight. */
export const bellRadius = (kg: number) => 0.088 * Math.cbrt(kg / 16);

/** Reads an evenly spaced closed track (Catmull-Rom); full turns between end and start are kept. */
export function readTrack(track: readonly number[], share: number): number {
  const count = track.length;
  if (count < 2) return track[0] ?? 0;
  const first = track[0] ?? 0;
  const turns = Math.round(((track[count - 1] ?? 0) - first) / 360) * 360;
  const value = (k: number) => {
    if (k < 0) return (track[k + count] ?? 0) - turns;
    if (k >= count) return (track[k - count] ?? 0) + turns;
    return track[k] ?? 0;
  };
  const at = (((share % 1) + 1) % 1) * count;
  const i = Math.floor(at);
  const u = at - i;
  const [a, b, c, d] = [value(i - 1), value(i), value(i + 1), value(i + 2)];
  return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
}

const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / (values.length || 1);

/** How often a repeating path changes direction; moves under half a centimetre do not count. */
export function turnsOf(path: readonly number[]): number {
  const ways: number[] = [];
  let from = path[0] ?? 0;
  for (const value of [...path, ...path]) {
    if (Math.abs(value - from) < 0.005) continue;
    ways.push(Math.sign(value - from));
    from = value;
  }
  const round = ways.slice(ways.length / 2);
  return round.filter((way, i) => way !== round.at(i - 1)).length;
}

/**
 * The balance as a person keeps it: braced. Keys with the same stance get the same shift, so a body
 * that only holds still does not sway under a moving weight. Where leaning would send the hips back
 * and forth more often than the movement itself does, one lean serves the whole repetition.
 */
export function braced(
  shift: readonly number[],
  hips: readonly number[],
  stances: readonly string[],
): number[] {
  const held = shift.map((_, i) => mean(shift.filter((_value, k) => stances[k] === stances[i])));
  const path = hips.map((hip, i) => hip + (held[i] ?? 0));
  return turnsOf(path) > Math.max(2, turnsOf(hips)) ? shift.map(() => mean(shift)) : held;
}

const mirror = (v: Vector3, side: Side) => (side === 'L' ? v.clone() : vec(-v.x, v.y, v.z));
const mirrorTurn = (q: Quaternion, side: Side) =>
  side === 'L' ? q.clone() : new Quaternion(q.x, -q.y, -q.z, q.w);

export class Rig {
  readonly skeleton: Skeleton;

  constructor(data: Pick<BodyData, 'joints'>) {
    this.skeleton = readSkeleton(data);
  }

  /** Works out elbows and balance for a movement, once. The library ships these precomputed. */
  prepare(move: Move, kg = 16): Tracks {
    const count = clamp(Math.round(move.duration * SAMPLES_PER_SECOND), 12, 48);
    const times = Array.from({ length: count }, (_, i) => (move.duration * i) / count);
    const zeros = times.map(() => 0);
    const still = move.keys.map(() => 0);
    let tracks: Tracks = { swivelL: zeros, swivelR: zeros, shiftX: still, shiftZ: still };
    const arms = () => {
      const tasks = times.map((time) => this.armTasks(move, time, tracks));
      const path = (side: Side) =>
        elbowPath(
          this.skeleton.arm,
          tasks.map((task) => task[side]),
        );
      tracks = { ...tracks, swivelL: path('L'), swivelR: path('R') };
    };
    arms();
    const balance = move.balance ?? 1;
    if (!balance) return tracks;
    for (let pass = 0; pass < 4; pass++) {
      const off = move.keys.map(({ t }) => this.offBalance(this.pose(move, t, tracks, kg)));
      tracks = {
        ...tracks,
        shiftX: tracks.shiftX.map((x, i) => x - (off[i]?.x ?? 0) * balance * 0.8),
        shiftZ: tracks.shiftZ.map((z, i) => z - (off[i]?.z ?? 0) * balance * 0.8),
      };
    }
    const { hips, stances } = stancesOf(move);
    tracks = {
      ...tracks,
      shiftX: braced(
        tracks.shiftX,
        hips.map(([x]) => x),
        stances,
      ),
      shiftZ: braced(
        tracks.shiftZ,
        hips.map(([, , z]) => z),
        stances,
      ),
    };
    arms();
    return tracks;
  }

  /** How far the centre of mass (body and weights) is from the middle of the feet. */
  offBalance(pose: BodyPose): Vector3 {
    const at = (name: string) => pose.bones.get(name)?.at ?? vec();
    const centre = vec();
    let mass = 0;
    for (const [from, to, share, where] of segments) {
      centre.addScaledVector(at(from).clone().lerp(at(to), where), share * BODY_KG);
      mass += share * BODY_KG;
    }
    for (const { at: grip, down, kg, kind } of pose.gear) {
      const reach = kind === 'kettlebell' ? 0.062 + bellRadius(kg) : 0;
      centre.addScaledVector(grip.clone().addScaledVector(down, reach), kg);
      mass += kg;
    }
    centre.divideScalar(mass);
    const support = vec();
    let carried = 0;
    for (const side of sides) {
      const share = pose.carried[side];
      support.addScaledVector(
        at(`foot${side}`)
          .clone()
          .lerp(at(`toe${side}`), 0.48),
        share,
      );
      carried += share;
    }
    if (!carried) return vec();
    return vec(centre.x - support.x / carried, 0, centre.z - support.z / carried);
  }

  pose(move: Move, time: number, tracks: Tracks = emptyTracks, kg = 16): BodyPose {
    const timeline = timelineAt(move, time);
    const share = time / move.duration;
    const bones = new Map<string, BonePose>();
    const angles: Record<string, number> = {};
    const feet = { L: this.foot(timeline, 'L'), R: this.foot(timeline, 'R') };
    const trunk = this.trunk(move, timeline, tracks, feet, bones, angles);
    for (const side of sides) this.leg(side, timeline, trunk, feet[side], bones, angles);
    const tasks = this.tasks(move, timeline, trunk);
    const hands = {
      L: this.arm(
        'L',
        move,
        timeline,
        trunk,
        tasks.L,
        readTrack(tracks.swivelL, share),
        bones,
        angles,
      ),
      R: this.arm(
        'R',
        move,
        timeline,
        trunk,
        tasks.R,
        readTrack(tracks.swivelR, share),
        bones,
        angles,
      ),
    };
    return {
      bones,
      hands,
      gear: heldGear(move, timeline, hands, trunk.chest, kg),
      effort: timeline.number((key) => key.effort, 0.6),
      angles,
      carried: { L: feet.L.carried, R: feet.R.carried },
    };
  }

  /** What both arms have to do at a moment. */
  private armTasks(move: Move, time: number, tracks: Tracks): Record<Side, ArmTask> {
    const timeline = timelineAt(move, time);
    const feet = { L: this.foot(timeline, 'L'), R: this.foot(timeline, 'R') };
    return this.tasks(move, timeline, this.trunk(move, timeline, tracks, feet));
  }

  /** A joint carried along by the bone that starts at `from`. */
  private carried(name: string, from: string | Vector3, bone: BonePose): Vector3 {
    const { joint } = this.skeleton;
    const origin = typeof from === 'string' ? joint(from) : from;
    return joint(name).clone().sub(origin).applyQuaternion(bone.turn).add(bone.at);
  }

  private foot(timeline: Timeline, side: Side): FootPose {
    const { joint } = this.skeleton;
    const out = outward(side);
    const [x = 0, z = 0, turn = 0, height = 0, heelUp = 0] = timeline.numbers(
      (key) => {
        const own: Foot | undefined = key[`foot${side}`];
        const foot = own ?? key.foot;
        const flip = own ? 1 : out;
        return foot && [foot[0] * flip, foot[1], foot[2] * flip, foot[3] ?? 0, foot[4] ?? 0];
      },
      [out * 0.13, -0.03, out * 10, 0, 0],
    );
    const heel = joint(`foot${side}`);
    const ball = joint(`toe${side}`).clone().sub(heel);
    const straight = -Math.atan2(ball.x, ball.z) / DEG;
    const flat = bend(0, 0, turn + straight);
    const foot = new Quaternion()
      .setFromEuler(new Euler(heelUp * DEG, turn * DEG, 0, 'YXZ'))
      .multiply(bend(0, 0, straight));
    const ankle = vec(x, heel.y + height, z);
    // With the heel up the foot turns about its ball, which stays where it is.
    if (heelUp > 0) {
      ankle.add(ball.clone().applyQuaternion(flat)).sub(ball.clone().applyQuaternion(foot));
    }
    const weight = timeline.number(sided('weight', side), 1);
    return {
      ankle,
      foot,
      toes: heelUp > 0 ? flat : foot,
      turn,
      carried: clamp(1 - height / 0.03, 0, 1) * weight,
    };
  }

  private trunk(
    move: Move,
    timeline: Timeline,
    tracks: Tracks,
    feet: Record<Side, FootPose>,
    bones?: Map<string, BonePose>,
    angles?: Record<string, number>,
  ): Trunk {
    const { joint } = this.skeleton;
    // The balance is part of the path, not a second movement on top of it: that made the hips wobble.
    const hips = timeline.track((key) => key.hip) ?? move.keys.map(() => STANDING);
    const hip = vec(
      timeline.between(hips.map(([x], i) => x + (tracks.shiftX[i] ?? 0))),
      timeline.between(hips.map(([, y]) => y)),
      timeline.between(hips.map(([, , z], i) => z + (tracks.shiftZ[i] ?? 0))),
    );
    const [tilt = 0, lean = 0, turn = 0] = timeline.numbers((key) => key.pelvis, [0, 0, 0]);
    const spine = timeline.numbers((key) => key.spine, [0, 0, 0]);
    const [round = 0, side = 0, twist = 0] = spine;
    const [nod = 0, tip = 0, look = 0] = timeline.numbers((key) => key.head, [0, 0, 0]);
    const pelvis = bend(tilt, lean, turn);
    this.settleHips(move, hip, pelvis, feet);

    const base: BonePose = { at: hip, turn: pelvis };
    const waist: BonePose = {
      at: this.carried('spine', HIPS, base),
      turn: pelvis.clone().multiply(bend(round / 2, side / 2, twist * 0.35)),
    };
    const chest: BonePose = {
      at: this.carried('chest', 'spine', waist),
      turn: waist.turn.clone().multiply(bend(round / 2, side / 2, twist * 0.65)),
    };
    if (bones && angles) {
      const neck: BonePose = {
        at: this.carried('neck', 'chest', chest),
        turn: chest.turn.clone().multiply(bend(nod * 0.45, tip * 0.45, look * 0.45)),
      };
      const head: BonePose = {
        at: this.carried('head', 'neck', neck),
        turn: chest.turn.clone().multiply(bend(nod, tip, look)),
      };
      bones.set('pelvis', { at: this.carried('pelvis', HIPS, base), turn: pelvis });
      bones.set('spine', waist);
      bones.set('chest', chest);
      bones.set('neck', neck);
      bones.set('head', head);
      bones.set('headTop', { at: this.carried('headTop', joint('head'), head), turn: head.turn });
      angles['lumbar'] = round / 2;
      angles['thorax'] = round / 2;
      angles['spineSide'] = side;
      angles['spineTurn'] = twist;
      angles['neck'] = nod;
    }
    return { hip, pelvis, chestAt: chest.at, chest: chest.turn };
  }

  /** Feet that stand do not slide: the hips come down before a leg would have to stretch. */
  private settleHips(move: Move, hip: Vector3, pelvis: Quaternion, feet: Record<Side, FootPose>) {
    const { limb } = this.skeleton;
    const base = { at: hip, turn: pelvis };
    if (move.straightLegs) {
      let shift = 0;
      for (const side of sides) {
        const top = this.carried(`thigh${side}`, HIPS, base);
        const { ankle } = feet[side];
        const length = (limb[side].thighLength + limb[side].shinLength) * 0.997;
        const run = Math.sqrt(Math.max(length ** 2 - (top.y - ankle.y) ** 2, 0));
        shift += (ankle.z + run - top.z) / 2;
      }
      hip.z += shift;
    }
    for (let pass = 0; pass < 3; pass++) {
      for (const side of sides) {
        if (feet[side].carried <= 0.2) continue;
        const top = this.carried(`thigh${side}`, HIPS, base);
        const { ankle } = feet[side];
        const length = (limb[side].thighLength + limb[side].shinLength) * LEG_STRETCH;
        const aside = Math.hypot(top.x - ankle.x, top.z - ankle.z);
        const highest = Math.sqrt(Math.max(length ** 2 - aside ** 2, 0.01));
        if (top.y - ankle.y > highest) hip.y -= top.y - ankle.y - highest;
      }
    }
  }

  private leg(
    side: Side,
    timeline: Timeline,
    trunk: Trunk,
    foot: FootPose,
    bones: Map<string, BonePose>,
    angles: Record<string, number>,
  ) {
    const { joint, limb } = this.skeleton;
    const { thigh, shin, thighLength, shinLength } = limb[side];
    const out = outward(side);
    const { pelvis } = trunk;
    const top = this.carried(`thigh${side}`, HIPS, { at: trunk.hip, turn: pelvis });
    const kneeTurn = (foot.turn + timeline.number(sided('knee', side)) * out) * DEG;
    // Knees point where the toes point; lying or hanging, where the hips point.
    const front = vec(Math.sin(kneeTurn), 0, Math.cos(kneeTurn)).addScaledVector(
      vec(0, 0, 1).applyQuaternion(pelvis),
      0.8,
    );
    const line = foot.ankle.clone().sub(top);
    const longest = (thighLength + shinLength) * LEG_STRETCH;
    const length = Math.min(line.length(), longest);
    line.normalize();
    const ankle = top.clone().addScaledVector(line, length);
    const along = (thighLength ** 2 - shinLength ** 2 + length ** 2) / (2 * length);
    const aside = Math.sqrt(Math.max(thighLength ** 2 - along ** 2, 0));
    const kneeSide = without(front, line).normalize();
    const knee = top.clone().addScaledVector(line, along).addScaledVector(kneeSide, aside);
    const thighNow = knee.clone().sub(top);
    const shinNow = ankle.clone().sub(knee);
    const forward = vec(0, 0, 1);
    const thighTurn = align(thigh, forward, thighNow, kneeSide);
    const shinTurn = align(shin, forward, shinNow, kneeSide);
    // The upper half of the thigh turns less than the knee does, like skin over a hip.
    const swung = new Quaternion()
      .setFromUnitVectors(
        thigh.clone().normalize().applyQuaternion(pelvis),
        thighNow.clone().normalize(),
      )
      .multiply(pelvis);
    const upperTurn = swung.slerp(thighTurn, 0.4);
    const set = (name: string, at: Vector3, turn: Quaternion) =>
      bones.set(`${name}${side}`, { at, turn });
    set('thigh', top, upperTurn);
    set(
      'thighT',
      this.carried(`thighT${side}`, `thigh${side}`, { at: top, turn: thighTurn }),
      thighTurn,
    );
    set('hipj', top, pelvis.clone().slerp(upperTurn, 0.5));
    set('shin', knee, shinTurn);
    set('kn', knee, thighTurn.clone().slerp(shinTurn, 0.5));

    const fromHip = thighNow.clone().normalize().applyQuaternion(pelvis.clone().invert());
    const shinWay = shinNow.clone().normalize();
    const footAngle = (turn: Quaternion) => {
      const sole = joint(`toe${side}`)
        .clone()
        .sub(joint(`foot${side}`));
      const level = Math.asin(-sole.y / sole.length()) / DEG;
      sole.applyQuaternion(turn).normalize();
      return 90 - Math.acos(clamp(-sole.dot(shinWay), -1, 1)) / DEG + level;
    };
    let { foot: footTurn, toes } = foot;
    let ankleAngle = footAngle(footTurn);
    if (foot.carried < 0.2) {
      // A foot in the air hangs from the shin the way a relaxed foot does.
      const easy = clamp(ankleAngle, limits.ankle[0] + 12, limits.ankle[1] - 15);
      const sideways = vec().crossVectors(kneeSide, shinWay).normalize();
      const back = spin(sideways, ankleAngle - easy);
      const other = spin(sideways, easy - ankleAngle);
      const gap = (turn: Quaternion) => Math.abs(footAngle(turn) - easy);
      const [one, two] = [back.multiply(footTurn), other.multiply(footTurn)];
      footTurn = gap(one) < gap(two) ? one : two;
      toes = footTurn;
      ankleAngle = footAngle(footTurn);
    }
    set('foot', ankle, footTurn);
    set('toe', this.carried(`toe${side}`, `foot${side}`, { at: ankle, turn: footTurn }), toes);
    angles[`hipFlex${side}`] = Math.atan2(fromHip.z, -fromHip.y) / DEG;
    angles[`hipSide${side}`] = Math.asin(clamp(fromHip.x * out, -1, 1)) / DEG;
    angles[`knee${side}`] =
      Math.acos(clamp(thighNow.clone().normalize().dot(shinWay), -1, 1)) / DEG;
    angles[`ankle${side}`] = ankleAngle;
  }

  /** Where the hands go, in the chest's frame. */
  private tasks(move: Move, timeline: Timeline, trunk: Trunk): Record<Side, ArmTask> {
    const { joint, arm } = this.skeleton;
    const back = trunk.chest.clone().invert();
    const half = move.hold === 'horns' ? 0.064 : (move.width ?? 0.043);
    const intoChest = (v: Vector3) => v.clone().sub(trunk.chestAt).applyQuaternion(back);
    const down = vec(0, -1, 0).applyQuaternion(back);
    const shoulder = joint('armL').clone().sub(joint('chest'));
    const middle = vec(0, shoulder.y, shoulder.z);
    const reach = arm.upper + arm.fore + 0.085;
    const put = (place: Place, side: Side | null): Vector3 => {
      const out = side ? outward(side) : 1;
      if ('room' in place) return intoChest(vec(place.room[0] * out, place.room[1], place.room[2]));
      if ('chest' in place) {
        return vec(place.chest[0] * out, place.chest[1], place.chest[2]).add(middle);
      }
      const [up, aside = 0, length = 1] = place.reach;
      const around = aside * DEG * out;
      return vec(
        Math.sin(up * DEG) * Math.sin(around),
        -Math.cos(up * DEG),
        Math.sin(up * DEG) * Math.cos(around),
      )
        .multiplyScalar(length * reach)
        .applyQuaternion(back)
        .add(side ? vec(shoulder.x * out, shoulder.y, shoulder.z) : middle);
    };
    const follow = (places: readonly Place[] | null, side: Side | null) => {
      const points = (places ?? [{ reach: [6, 60, 0.97] }]).map((place) => put(place, side));
      const grip = vec(
        timeline.between(points.map((p) => p.x)),
        timeline.between(points.map((p) => p.y)),
        timeline.between(points.map((p) => p.z)),
      );
      // Between two points the hand would cut the corner, and a straight arm would bend and stretch
      // again on the way, like rubber. A locked elbow stays locked: the hand goes around in an arc.
      const holding = move.gear !== 'none' && (side === null || (move.hands ?? 'R').includes(side));
      const from = holding ? LOCKED.loaded : LOCKED.free;
      const locked = timeline.between(
        (places ?? []).map((place) => ('reach' in place && (place.reach[2] ?? 1) >= from ? 1 : 0)),
      );
      return locked > 0 ? grip.lerp(this.stretched(grip, side, half), locked) : grip;
    };
    const together = move.hold === 'handle' || move.hold === 'horns' || move.hold === 'wide';
    const centre = together
      ? follow(
          timeline.track((key) => key.both),
          null,
        )
      : null;

    const taskOf = (side: Side): ArmTask => {
      const out = outward(side);
      if (centre) {
        const horns = move.hold === 'horns';
        // Told how the palms turn, the hands follow the forearms; otherwise they follow the bar.
        const free = horns || timeline.track(sided('palm', side)) !== null;
        const hand: HandHold = free
          ? { kind: 'free', palm: timeline.number(sided('palm', side)), wrist: 0 }
          : {
              kind: 'handle',
              thumb: vec(move.under ? 1 : -1, 0, 0),
              give: move.hold === 'wide' ? 0.6 : 0.8,
            };
        return {
          grip: mirror(centre.clone().add(vec(out * half, 0, 0)), side),
          hand,
          down: mirror(down, side),
          load: 0.5,
          hangs: move.hangs,
        };
      }
      const grip = mirror(follow(timeline.track(sided('hand', side)), side), side);
      if (move.planted) {
        const fingers = vec(0, 0, 1).applyQuaternion(
          bend(0, 0, timeline.number(sided('fingers', side)) * out),
        );
        const palm = vec(0, -1, 0);
        const thumb = vec().crossVectors(palm, fingers).multiplyScalar(out);
        const hand: HandHold = {
          kind: 'planted',
          palm: mirror(palm.applyQuaternion(back), side),
          thumb: mirror(thumb.applyQuaternion(back), side),
        };
        return { grip, hand, down: mirror(down, side), load: 0.4, hangs: true };
      }
      return {
        grip,
        hand: {
          kind: 'free',
          palm: timeline.number(sided('palm', side)),
          wrist: timeline.number(sided('wrist', side)),
        },
        down: mirror(down, side),
        load: (move.hands ?? 'R').includes(side) ? 1 : 0,
        hangs: move.hangs,
      };
    };
    return { L: taskOf('L'), R: taskOf('R') };
  }

  /**
   * The same direction with the arms at full length, in the chest's frame. Without a side it is the
   * middle between two hands that are `half` apart to each side.
   */
  private stretched(grip: Vector3, side: Side | null, half: number): Vector3 {
    const { joint, arm } = this.skeleton;
    const length =
      Math.hypot((arm.upper + arm.fore) * STRETCH + arm.grip[0], arm.grip[1], arm.grip[2]) + SPARE;
    const rest = joint('armL').clone().sub(joint('chest'));
    const from = side ? mirror(rest, side) : vec(0, rest.y, rest.z);
    const way = grip.clone().sub(from).normalize();
    const reach = (one: Side) => {
      const apart = side ? vec() : vec(outward(one) * half, 0, 0);
      let far = length;
      // The shoulder comes along with the arm.
      for (let pass = 0; pass < 3; pass++) {
        const hand = from.clone().addScaledVector(way, far).add(apart);
        const upper = mirror(hand, one).sub(rest).normalize();
        const gap = from
          .clone()
          .add(apart)
          .sub(mirror(girdle(arm, upper).shoulder, one));
        const along = gap.dot(way);
        far = Math.sqrt(Math.max(along ** 2 - gap.lengthSq() + length ** 2, 0)) - along;
      }
      return far;
    };
    return from.addScaledVector(way, side ? reach(side) : Math.min(reach('L'), reach('R')));
  }

  private arm(
    side: Side,
    move: Move,
    timeline: Timeline,
    trunk: Trunk,
    task: ArmTask,
    swivel: number,
    bones: Map<string, BonePose>,
    angles: Record<string, number>,
  ): HandPose {
    const { limb } = this.skeleton;
    const rest = limb[side];
    const held = holdArm(this.skeleton.arm, task, swivel);
    const point = (v: Vector3) => mirror(v, side).applyQuaternion(trunk.chest).add(trunk.chestAt);
    const way = (v: Vector3) => mirror(v, side).applyQuaternion(trunk.chest);
    const turned = (q: Quaternion) => trunk.chest.clone().multiply(mirrorTurn(q, side));
    const set = (name: string, at: Vector3, turn: Quaternion) =>
      bones.set(`${name}${side}`, { at, turn });
    const chest = { at: trunk.chestAt, turn: trunk.chest };

    const collarbone = turned(held.collarbone);
    const blade = turned(held.blade);
    const shoulder = point(held.shoulder);
    const elbow = point(held.elbow);
    const wrist = point(held.wrist);
    const upper = way(held.upper);
    const fore = way(held.fore);
    const fold = way(held.fold);
    set('clav', this.carried(`clav${side}`, 'chest', chest), collarbone);
    set('scap', point(held.bladeAt), blade);

    // Skin near the shoulder follows the swing of the arm but only part of its turn.
    const full = align(rest.upperArm, rest.fold, upper, fold);
    const swung = new Quaternion()
      .setFromUnitVectors(rest.upperArm.clone().normalize().applyQuaternion(blade), upper)
      .multiply(blade);
    const root = swung.clone().slerp(full, 0.35);
    const lower = swung.clone().slerp(full, 0.85);
    set('arm', shoulder, root);
    set('armT', this.carried(`armT${side}`, `arm${side}`, { at: shoulder, turn: full }), lower);
    set('delt', shoulder, blade.clone().slerp(root, 0.5));

    const fingers = way(held.fingers);
    const thumb = way(held.thumb);
    const palm = way(held.palm);
    const hand = align(rest.fingers, rest.thumb, fingers, thumb);
    const hinge = vec().crossVectors(rest.upperArm, rest.fold).normalize();
    const hingeNow = vec().crossVectors(upper, fold).normalize();
    const straight = align(rest.foreArm, hinge, fore, hingeNow);
    // The forearm's rotation is spread from elbow to wrist.
    const twist = hand.clone().multiply(straight.clone().invert());
    const angle = 2 * Math.atan2(vec(twist.x, twist.y, twist.z).dot(fore), twist.w);
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle)) / DEG;
    const nearElbow = spin(fore, turn * 0.15).multiply(straight);
    set('fore', elbow, nearElbow);
    set(
      'foreT',
      this.carried(`foreT${side}`, `fore${side}`, { at: elbow, turn: straight }),
      spin(fore, turn * 0.62).multiply(straight),
    );
    set('elb', elbow, lower.clone().slerp(nearElbow, 0.5));
    set('hand', wrist, hand);
    const closed = timeline.number(sided('grip', side), move.planted ? 0 : 1);
    this.fingers(side, { at: wrist, turn: hand }, closed, move.planted ?? false, bones);
    for (const [name, value] of Object.entries(held.angles)) angles[`${name}${side}`] = value;

    const grip = wrist
      .clone()
      .addScaledVector(fingers, rest.grip[0])
      .addScaledVector(thumb, rest.grip[1])
      .addScaledVector(palm, rest.grip[2]);
    return { grip, fingers, thumb, palm, shoulder, elbow };
  }

  private fingers(
    side: Side,
    hand: BonePose,
    closed: number,
    flat: boolean,
    bones: Map<string, BonePose>,
  ) {
    const { joint, limb } = this.skeleton;
    const { fingers, thumb, palm } = limb[side];
    const curlAxis = vec().crossVectors(fingers, palm).normalize();
    const reach = (from: string, to: string) =>
      joint(`${to}${side}`)
        .clone()
        .sub(joint(`${from}${side}`));
    const curls = flat ? [-10, -8, -4] : [58, 72, 38].map((d) => d * closed + (1 - closed) * 6);
    for (const finger of [2, 3, 4, 5]) {
      let turn = hand.turn;
      let at = reach('hand', `f${finger}1`).applyQuaternion(hand.turn).add(hand.at);
      curls.forEach((curl, i) => {
        turn = turn.clone().multiply(spin(curlAxis, curl));
        bones.set(`f${finger}${i + 1}${side}`, { at, turn });
        at = reach(`f${finger}${i + 1}`, `f${finger}${i + 2}`)
          .applyQuaternion(turn)
          .add(at);
      });
    }
    // The thumb closes over the fingers from the other side of the handle.
    let at = reach('hand', 'f11').applyQuaternion(hand.turn).add(hand.at);
    const ways = [
      [0.62, 0.7, 0.3],
      [0.8, 0.45, -0.38],
      [0.5, 0.12, -0.86],
    ] as const;
    ways.forEach(([along, out, across], i) => {
      const rest = reach(`f1${i + 1}`, `f1${i + 2}`).normalize();
      const goal = fingers
        .clone()
        .multiplyScalar(along)
        .addScaledVector(palm, out)
        .addScaledVector(thumb, across)
        .normalize()
        .lerp(rest, 1 - closed)
        .normalize();
      const turn = hand.turn.clone().multiply(new Quaternion().setFromUnitVectors(rest, goal));
      bones.set(`f1${i + 1}${side}`, { at, turn });
      at = reach(`f1${i + 1}`, `f1${i + 2}`)
        .applyQuaternion(turn)
        .add(at);
    });
  }
}

/**
 * Where the hips are at every key, and a name for the stance (hips and feet): the same name, the same
 * stance, whatever the trunk and the arms do above it.
 */
function stancesOf(move: Move) {
  const { track } = timelineAt(move, 0);
  const hips = track((key) => key.hip) ?? move.keys.map(() => STANDING);
  const parts: ((key: Key) => unknown)[] = [
    sided('foot', 'L'),
    sided('foot', 'R'),
    sided('weight', 'L'),
    sided('weight', 'R'),
  ];
  const others = parts.map((read) => track(read));
  const stances = hips.map((hip, i) => JSON.stringify([hip, ...others.map((part) => part?.[i])]));
  return { hips, stances };
}

/** Where the weights are, from the hands that hold them. */
function heldGear(
  move: Move,
  timeline: Timeline,
  hands: Record<Side, HandPose>,
  chest: Quaternion,
  kg: number,
): HeldGear[] {
  const kind = move.gear ?? 'kettlebell';
  // Zero kilograms is the exercise without a weight: nothing in the hand.
  if (kind === 'none' || (kg <= 0 && kind !== 'barbell')) return [];
  const swing = (side?: Side) =>
    timeline.number(side ? sided('swing', side) : (key) => key.swing) * DEG;
  const across = vec(1, 0, 0).applyQuaternion(chest);
  const middle = hands.L.grip.clone().add(hands.R.grip).multiplyScalar(0.5);
  if (move.hold === 'horns') {
    // The ball hangs, leaning a little toward the body.
    const down = vec(0, 0, -0.24)
      .applyQuaternion(chest)
      .add(vec(0, -0.97, 0))
      .normalize();
    const level = without(across, down).normalize();
    return [{ kind, at: middle.addScaledVector(down, -0.045), axis: level, down, kg }];
  }
  if (move.hold === 'handle' || move.hold === 'wide') {
    const down = hands.L.fingers
      .clone()
      .add(hands.R.fingers)
      .normalize()
      .applyAxisAngle(across, -swing());
    return [{ kind, at: middle, axis: across, down: move.hangs ? vec(0, -1, 0) : down, kg }];
  }
  if (move.planted) return [];
  return sides
    .filter((side) => (move.hands ?? 'R').includes(side))
    .map((side) => {
      const hand = hands[side];
      const around = vec().crossVectors(hand.fingers, hand.palm.clone().negate()).normalize();
      const down = move.hangs
        ? vec(0, -1, 0)
        : hand.fingers.clone().applyAxisAngle(around, swing(side));
      return { kind, at: hand.grip, axis: hand.thumb, down, kg };
    });
}
